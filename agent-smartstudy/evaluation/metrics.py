"""Read-only system/daemon measurements. Missing values remain null, not zero."""
from ctypes import Structure, c_ulong, c_ulonglong, byref, sizeof
from pathlib import Path
import json
import os
import platform
import re
import subprocess
import threading


def nonnegative(value):
    return value if type(value) is int and value >= 0 else None


def chat_metrics(body):
    body = body if isinstance(body, dict) else {}
    def seconds(key):
        value = nonnegative(body.get(key))
        return value / 1_000_000_000 if value is not None else None
    output = nonnegative(body.get("eval_count"))
    duration = seconds("eval_duration")
    return {
        "total_seconds": seconds("total_duration"),
        "load_seconds": seconds("load_duration"),
        "prompt_tokens": nonnegative(body.get("prompt_eval_count")),
        "prompt_cached_tokens": nonnegative(body.get("prompt_eval_cached_count")),
        "prompt_eval_seconds": seconds("prompt_eval_duration"),
        "output_tokens": output,
        "eval_seconds": duration,
        "output_tokens_per_second": output / duration if output is not None and duration else None,
    }


def model_residency(body, model):
    unknown = {"loaded": None, "resident_bytes": None, "vram_bytes": None, "context_length": None}
    if not isinstance(body, dict) or not isinstance(body.get("models"), list):
        return unknown
    for row in body["models"]:
        if isinstance(row, dict) and row.get("name", row.get("model")) == model:
            return {"loaded": True, "resident_bytes": nonnegative(row.get("size")),
                    "vram_bytes": nonnegative(row.get("size_vram")), "context_length": nonnegative(row.get("context_length"))}
    return {**unknown, "loaded": False}


def memory_snapshot():
    """Total/available system RAM, not the memory of one Ollama process."""
    system = platform.system()
    try:
        if system == "Windows":
            import ctypes
            class MemoryStatus(Structure):
                _fields_ = [("length", c_ulong), ("memory_load", c_ulong)] + [
                    (name, c_ulonglong) for name in
                    ("total_phys", "avail_phys", "total_page", "avail_page", "total_virtual", "avail_virtual", "avail_extended")
                ]
            status = MemoryStatus()
            status.length = sizeof(status)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(byref(status)):
                return status.total_phys, status.avail_phys, "Windows GlobalMemoryStatusEx"
        elif system == "Linux":
            values = {}
            for line in Path("/proc/meminfo").read_text(encoding="ascii").splitlines():
                name, _, value = line.partition(":")
                if name in ("MemTotal", "MemAvailable"):
                    values[name] = int(value.split()[0]) * 1024
            return values["MemTotal"], values["MemAvailable"], "Linux /proc/meminfo"
        elif system == "Darwin":
            total = int(subprocess.check_output(["sysctl", "-n", "hw.memsize"], text=True, timeout=3))
            stats = subprocess.check_output(["vm_stat"], text=True, timeout=3)
            page = int(re.search(r"page size of (\d+) bytes", stats).group(1))
            values = dict(re.findall(r"^(Pages (?:free|inactive|speculative)):\s+(\d+)\.", stats, re.MULTILINE))
            available = sum(int(values[name]) for name in ("Pages free","Pages inactive","Pages speculative")) * page
            return total, available, "macOS estimate (free+inactive+speculative)"
    except (OSError, ValueError, KeyError, AttributeError, subprocess.SubprocessError):
        pass
    return None, None, "unavailable"


class MemorySampler:
    """Sample available system memory during each request; no extra dependency."""
    def __init__(self):
        self.stop = threading.Event()
        self.samples = []
        self.total = None
        self.method = "unavailable"
        self.worker = threading.Thread(target=self._run, daemon=True)

    def _sample(self):
        total, available, method = memory_snapshot()
        self.total, self.method = total, method
        if available is not None:
            self.samples.append(available)

    def _run(self):
        while not self.stop.wait(0.5):
            self._sample()

    def __enter__(self):
        self._sample()
        self.worker.start()
        return self

    def __exit__(self, *_):
        self.stop.set()
        self.worker.join()
        self._sample()

    def result(self):
        before = self.samples[0] if self.samples else None
        minimum = min(self.samples) if self.samples else None
        return {"method": self.method, "total_bytes": self.total, "samples": len(self.samples),
                "available_before_bytes": before, "min_available_bytes": minimum,
                "peak_used_delta_bytes": max(0, before - minimum) if before is not None and minimum is not None else None}


def hardware():
    total, _, method = memory_snapshot()
    cpu = platform.processor() or platform.machine()
    gpu = []
    if platform.system() == "Windows":
        try:
            raw = subprocess.check_output(["powershell.exe","-NoProfile","-NonInteractive","-Command",
                "$c=Get-CimInstance Win32_Processor; $g=Get-CimInstance Win32_VideoController; "
                "@{cpu=@($c | ForEach-Object Name); gpu=@($g | ForEach-Object Name)} | ConvertTo-Json -Compress"],
                text=True, encoding="utf-8", errors="replace", timeout=20)
            info=json.loads(raw)
            cpu=", ".join(info.get("cpu", [])) or cpu
            gpu=info.get("gpu", [])
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    elif platform.system() == "Darwin":
        try:
            cpu=subprocess.check_output(["sysctl","-n","machdep.cpu.brand_string"],text=True,timeout=3).strip() or cpu
        except (OSError, subprocess.SubprocessError):
            pass
        try:
            info=json.loads(subprocess.check_output(["system_profiler","SPDisplaysDataType","-json"],text=True,timeout=15))
            gpu=[row.get("sppci_model","") for row in info.get("SPDisplaysDataType",[]) if row.get("sppci_model")]
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    elif platform.system() == "Linux":
        try:
            cpu = next(line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines()
                       if line.startswith("model name"))
        except (OSError, StopIteration):
            pass
    return {"os":platform.system(),"os_release":platform.release(),"architecture":platform.machine(),
            "python":platform.python_version(),"logical_cpus":os.cpu_count(),"cpu":cpu,"gpu":gpu,
            "system_ram_bytes":total,"memory_method":method}
