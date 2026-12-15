"""Write the authorized Hubble client's current buffer to a private local file."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile


def export(client, directory):
    directory = directory.expanduser().resolve()
    if not directory.is_dir() or directory.stat().st_mode & 0o077:
        raise ValueError("Choose a private directory accessible only to its owner.")
    if directory.stat().st_uid != os.getuid():
        raise ValueError("The output directory must belong to the current user.")
    if any((parent / ".git").exists() for parent in (directory, *directory.parents)):
        raise ValueError("Keep Hubble exports outside Git checkouts.")

    # Never parse or re-encode stdout. Interrupted reads keep a distinct suffix.
    with tempfile.NamedTemporaryFile(dir=directory, prefix="hubble-", suffix=".partial",
                                     delete=False) as stream:
        path = Path(stream.name)
        try:
            subprocess.run([client, "observe", "--all", "--use-default-field-masks=false",
                            "--output", "jsonpb"], stdout=stream, check=True, timeout=180)
            if not stream.tell():
                raise ValueError("The client returned no records.")
        except BaseException:
            if not stream.tell():
                path.unlink()
            else:
                print(f"Incomplete export retained privately at {path}")
            raise
    final = path.with_suffix(".jsonl")
    os.link(path, final)
    path.unlink()
    return final


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--client", default="hubble")
    args = parser.parse_args()
    try:
        print(export(args.client, args.directory))
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        parser.exit(1, f"Export unavailable: {error}\n")
