"""生成独立书库。无参数时将 EPUB 写到标准输出。"""
import io
import sys
import zipfile
from pathlib import Path


def epub():
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        def put(name, body):
            archive.writestr(zipfile.ZipInfo(name), body.encode())

        put("mimetype", "application/epub+zip")
        put("META-INF/container.xml", """<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
        <rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>""")
        put("book.opf", """<package version="3.0" unique-identifier="uid" xmlns="http://www.idpf.org/2007/opf">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:fishpane:dawn</dc:identifier>
        <dc:title>Harbor at Dawn</dc:title><dc:language>en</dc:language>
        <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata>
        <manifest><item id="nav" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>
        <item id="img" href="sun.svg" media-type="image/svg+xml"/>
        <item id="a" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
        <item id="b" href="chapter2.xhtml" media-type="application/xhtml+xml"/></manifest>
        <spine><itemref idref="a"/><itemref idref="b"/></spine></package>""")
        put("sun.svg", '<svg xmlns="http://www.w3.org/2000/svg" width="42" height="42"><circle cx="21" cy="21" r="18" fill="orange"/></svg>')
        head = '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Dawn</title></head><body>'
        put("nav.xhtml", head + '<nav epub:type="toc"><ol><li><a href="chapter1.xhtml">Low tide</a></li><li><a href="chapter2.xhtml">High tide</a></li></ol></nav></body></html>')
        for i, title in enumerate(["Low tide", "High tide"], 1):
            put(f"chapter{i}.xhtml", head + f'<h1>{title}</h1><img alt="Sun" src="sun.svg"/><a href="chapter{3-i}.xhtml">Cross the bay</a>' +
                "".join(f"<p>Watch {n}. A copper boat drifted under the pier. 港湾の朝。灯塔旁升起一缕薄雾。</p>" for n in range(60)) + "</body></html>")
    return data.getvalue()


def generate(root):
    root.mkdir(parents=True, exist_ok=False)
    for n in range(128):
        folder = root / f"bay-{n // 32}" / "inner"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"note-{n % 32}.txt").write_text(f"第一章 潮汐\n第{n}盏灯亮了。\n第二章 归港\n风停了。", encoding="utf8")
    for size in (30000, 120000):
        with (root / f"{size}.txt").open("w", encoding="utf8") as out:
            for i in range(size):
                print(f"第{i // 5000 + 1}章 雾海" if i % 5000 == 0 else f"潮位记录{i:06}，堤岸的钟响了。The blue buoy turned east. 波が静まった。", file=out)
    for encoding in ("utf-8", "utf-16", "utf-16-be", "gb18030", "big5", "shift_jis"):
        text = "第一章 海岸\n" + ("青い波が来た。" if encoding == "shift_jis" else "海風穿過小港。") * 80
        (root / f"{encoding}.txt").write_bytes(text.encode(encoding))
    (root / "line.txt").write_text("波" * 120000, encoding="utf8")
    (root / "empty.txt").touch()
    (root / "invalid.txt").write_bytes(bytes([255, 0, 254, 11, 0]))
    (root / "dawn.epub").write_bytes(epub())
    (root / "broken.epub").write_bytes(epub()[:80])
    (root / "pier.md").write_text("# Pier\n\n**Low tide** 港口", encoding="utf8")
    (root / "missing.uri").write_text("missing.epub", encoding="utf8")


if __name__ == "__main__":
    if len(sys.argv) == 1:
        sys.stdout.buffer.write(epub())
    else:
        generate(Path(sys.argv[1]))
