#!/usr/bin/env python3
"""Turn downloaded public-domain texts into the paged JSON the library reader uses.

Usage: python3 -I scripts/build-library-texts.py <folder>
The folder holds (sources and rights: LIBRARY-BOOKS.md):
  rabbit.txt  oz.html  alice.html  peter-pan.html

Saved bookmarks are page numbers, so re-running this with a different PAGE_WORDS
moves every child's place. Fix typos in the JSON by hand instead.
"""
import html
import json
import re
import sys
from pathlib import Path

PAGE_WORDS = 90
SHORT_PAGE_WORDS = 70  # Peter Rabbit
OUT = Path(__file__).resolve().parent.parent / 'src/library/texts'
SENTENCE_END = re.compile(r'(?<!Mr)(?<!Mrs)(?<!Esq)([.!?][”’)]*) +(?=[“‘(]*[A-Z])')


def words(text):
    return re.findall(r'\w+', text)


def split_long(par, limit):
    """Split one paragraph into sentence groups of at most about `limit` words."""
    if '\n' in par or len(par.split()) <= limit:
        return [par]
    parts, cur = [], ''
    for s in SENTENCE_END.sub('\\1\n', par).split('\n'):
        if cur and len((cur + ' ' + s).split()) > limit:
            parts.append(cur)
            cur = s
        else:
            cur = f'{cur} {s}'.strip()
    return parts + [cur]


def paginate(pars, limit=PAGE_WORDS):
    pages, cur, n = [], [], 0
    for par in (piece for p in pars for piece in split_long(p, limit)):
        k = len(par.split())
        if cur and n + k > limit:
            pages.append(cur)
            cur, n = [], 0
        cur.append(par)
        n += k
    return pages + [cur]


def clean(fragment):
    fragment = re.sub(r'\s+', ' ', fragment)
    fragment = re.sub(r' ?<br ?/?> ?', '\n', fragment)
    text = html.unescape(re.sub(r'<[^>]+>', '', fragment)).replace('\u2060', '')
    text = re.sub(r'[ \u00a0\u200a\u202f]+', ' ', text)
    return '\n'.join(line.strip() for line in text.strip().split('\n'))


def standard_ebook(path):
    src = re.sub(r'src="data:[^"]*"', '', path.read_text('utf-8'))
    chapters = []
    for body in re.findall(r'<section[^>]*id="chapter-\d+"[^>]*>(.*?)</section>', src, re.S):
        title = clean(re.search(r'<p epub:type="title">(.*?)</p>', body, re.S).group(1))
        body = re.sub(r'<hgroup>.*?</hgroup>|<figure.*?</figure>', '', body, flags=re.S)
        body = re.sub(r'<hr ?/?>', '<p>* * *</p>', body)
        pars = [clean(p) for p in re.findall(r'<p\b[^>]*>(.*?)</p>', body, re.S)]
        # Nothing outside <p> may be lost
        assert words(clean(re.sub(r'</p>', ' ', body))) == words(' '.join(pars)), title
        chapters.append((title, [p for p in pars if p]))
    return chapters


def peter_rabbit(path):
    """Plain text; every pair of pictures marks one opening of the original book."""
    src = path.read_text('utf-8-sig').replace('\r', '')
    src = src[src.index('Once upon a time') : src.index('THE END')]
    pages = []
    for opening in re.split(r'(?:\[Illustration\]\s*)+', src):
        pars = []
        for par in re.split(r'\n\s*\n', opening.strip()):
            joiner = '\n' if par.lstrip().startswith('Flopsy,\n') else ' '
            par = joiner.join(line.strip() for line in par.strip().split('\n'))
            par = re.sub(r"(^|[\s—-])'", r'\1‘', par.replace('--', '—')).replace("'", '’')
            if par:
                pars.append(par)
        if pars:
            pages += paginate(pars, SHORT_PAGE_WORDS)
    return pages


def write(name, chapters):
    data = {'chapters': [{'title': t, 'pages': p} for t, p in chapters]}
    dump = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    assert not re.search('gutenberg|<|\\[Illustration', dump, re.I), name
    (OUT / f'{name}.json').write_text(dump + '\n', 'utf-8')
    pages = [p for _, c in chapters for p in c]
    sizes = [sum(len(x.split()) for x in p) for p in pages]
    print(f'{name}: {len(chapters)} chapters, {len(pages)} pages, {sum(sizes)} words, longest page {max(sizes)}')


src_dir = Path(sys.argv[1])
write('peter-rabbit', [('The Tale of Peter Rabbit', peter_rabbit(src_dir / 'rabbit.txt'))])
for name in ('oz', 'alice', 'peter-pan'):
    chapters = []
    for title, pars in standard_ebook(src_dir / f'{name}.html'):
        pages = paginate(pars)
        assert words(' '.join(pars)) == words(' '.join(x for p in pages for x in p)), title
        chapters.append((title, pages))
    write(name, chapters)
