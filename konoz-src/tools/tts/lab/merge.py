"""يدمج نتائج المحركات في src/audio/samples/manifest.json"""
import json, os, glob, sys
root = sys.argv[1]; out = {'voices': [], 'scripts': json.load(open(os.path.join(os.path.dirname(__file__), 'scripts.json'), encoding='utf-8'))}
for f in sorted(glob.glob(os.path.join(root, '*', 'manifest.json'))):
    out['voices'] += json.load(open(f, encoding='utf-8'))['voices']
json.dump(out, open(os.path.join(root, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out['voices']), 'voices')
