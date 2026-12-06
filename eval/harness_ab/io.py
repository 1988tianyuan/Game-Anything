"""Artifact I/O, hashes and submission limits."""

from contextlib import suppress
import hashlib
import json
import os
from pathlib import Path
import signal
import stat
import subprocess
from tempfile import NamedTemporaryFile

REPO = Path(__file__).resolve().parents[2]

def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

def read(file):
    return json.loads(Path(file).read_text(encoding="utf-8"))

def write(file, value):
    """Replace a JSON artifact only after the new contents have been written."""
    path = Path(file)
    contents = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(contents)
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)

def sha(data):
    return hashlib.sha256(data.encode("utf-8") if isinstance(data, str) else data).hexdigest()

def hash_file(file):
    return sha(file.read_bytes())

def inside(root, relative):
    require(isinstance(relative, str) and not any(char in relative for char in "\\:\0")
            and not set(relative.split("/")) & {"", ".", ".."}, "Expected a package-relative path")
    return Path(root) / relative

def inventory(root, *, max_files=1000, max_bytes=32 * 1024**2):
    root, files, size = Path(root), {}, 0
    require(stat.S_ISDIR(root.lstat().st_mode), "Submission must be a real directory")

    def visit(directory):
        nonlocal size
        for file in sorted(directory.iterdir(), key=lambda path: path.name.encode("utf-16-be")):
            info = file.lstat()
            if stat.S_ISDIR(info.st_mode):
                visit(file)
                continue
            require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, "Submission contains a link or special file")
            size += info.st_size
            require(len(files) < max_files and size <= max_bytes, "Submission exceeds artifact limits")
            files[file.relative_to(root).as_posix()] = hash_file(file)

    visit(root)
    return files

def sample_rng(seed):
    while True:
        seed = (1664525 * seed + 1013904223) & 0xFFFFFFFF
        yield seed / 2**32

def communicate(command, *, timeout, grace=0, input=None, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kwargs):
    """Run with a deadline covering all subprocesses in the new group."""
    with subprocess.Popen(command, start_new_session=True, stdin=subprocess.PIPE,
                          stdout=stdout, stderr=stderr, **kwargs) as process:
        try:
            try:
                out, err = process.communicate(input, timeout=timeout)
            except subprocess.TimeoutExpired:
                if grace:
                    with suppress(ProcessLookupError, subprocess.TimeoutExpired):
                        os.killpg(process.pid, signal.SIGTERM)
                        process.wait(timeout=grace)
                raise
        except BaseException as error:
            with suppress(ProcessLookupError):
                os.killpg(process.pid, signal.SIGKILL)
            if isinstance(error, subprocess.TimeoutExpired):
                process.communicate()
                error.returncode = process.returncode
            else:
                process.wait()
            raise
        return process.returncode, out, err

def command_output(*args, cwd=REPO):
    return subprocess.check_output(args, cwd=cwd, text=True, timeout=120).strip()

def require(condition, message):
    if not condition:
        raise ValueError(message)
