from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

dest = Path(__file__).parent / "data" / "danish.csv"
url = "https://vincentarelbundock.github.io/Rdatasets/csv/evir/danish.csv"
if __name__ == "__main__":
    raw = dest.read_bytes() if dest.exists() else urlopen(url, timeout=30).read()
    if (
        sha256(raw).hexdigest()
        != "183cd3848014fd6e4a1f17e411b498c77049d70d8dcaaafedc35fe215c572288".replace(
            " ", ""
        )
    ):
        raise ValueError(
            "Unexpected Danish dataset checksum. Verify the source before use."
        )
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(raw)
    print("Verified Danish fire sample.")
