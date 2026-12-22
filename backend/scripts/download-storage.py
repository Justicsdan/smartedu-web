import json
import urllib.request
from pathlib import Path

env = {}
for line in Path('backend/.env').read_text().splitlines():
    if '=' in line and not line.strip().startswith('#'):
        key, value = line.split('=', 1)
        env[key.strip()] = value.strip().strip('"').strip("'")

base = env['SUPABASE_URL'].rstrip('/')
key = env['SUPABASE_SERVICE_ROLE_KEY']
headers = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
root = Path('backend/data/storage')
buckets = ['passports', 'school-logos', 'lesson-plans']

def list_items(bucket, prefix=''):
    body = json.dumps({'prefix': prefix, 'limit': 1000, 'offset': 0, 'sortBy': {'column': 'name', 'order': 'asc'}}).encode()
    req = urllib.request.Request(base + '/storage/v1/object/list/' + bucket, data=body, headers=headers, method='POST')
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read())

def walk(bucket, prefix=''):
    files = []
    for item in list_items(bucket, prefix):
        name = item.get('name')
        if not name:
            continue
        path = prefix + name
        if item.get('id') is None and item.get('metadata') is None:
            files.extend(walk(bucket, path + '/'))
        else:
            files.append(path)
    return files

for bucket in buckets:
    files = walk(bucket)
    print(bucket, len(files))
    for path in files:
        target = root / bucket / path
        target.parent.mkdir(parents=True, exist_ok=True)
        url = base + '/storage/v1/object/' + bucket + '/' + urllib.request.quote(path)
        req = urllib.request.Request(url, headers={'apikey': key, 'Authorization': 'Bearer ' + key})
        with urllib.request.urlopen(req, timeout=60) as res:
            target.write_bytes(res.read())
        print('DOWNLOADED', bucket, path, target.stat().st_size)
print('STORAGE_DOWNLOAD_DONE')
