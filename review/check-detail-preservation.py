"""Verify the presentation migration against the captured pre-edit templates.

This check deliberately compares expressions/actions/tabs rather than markup,
which changed from entity cards to semantic sections and presentation children.
"""
from pathlib import Path
import json,re

baseline=json.loads(Path('review/detail-presentation-baseline.json').read_text(encoding='utf-8'))
dates=json.loads(Path('review/detail-date-migrations.json').read_text(encoding='utf-8'))
rows=[]
failed=[]
for entry in baseline:
 p=Path(entry['file'])
 sources='\n'.join(x.read_text(encoding='utf-8') for x in p.parent.glob('*.html'))
 compact=re.sub(r'\s+','',sources)
 missing=[]
 for value in entry['interpolations']:
  value=re.sub(r'\s+','',value)
  if value=="'table.columns.id'|translate" and ('app-technical-details' in sources or '[recordId]' in sources): continue
  if value=='current.id' and '[recordId]="record().id"' in sources: continue
  if value=="'wallet.cases.columns.reference'|translate" and 'recordIdLabel="wallet.cases.columns.reference"' in sources: continue
  if value not in compact:
   date=next((d for d in dates if re.sub(r'\s+','',d['original'])==value and Path(d['file']).parent==p.parent),None)
   if date:
    markup=re.sub(r'\[empty\]="\((.*?)\)"', r'[empty]="\1"',date['markup'])
    if re.sub(r'\s+','',markup) in compact: continue
   missing.append(value)
 for value in entry['actions']:
  if re.sub(r'\s+','',value) not in compact: missing.append(value)
 for tab in entry['tabs']:
  if 'appDetailTabContent="'+tab+'"' not in sources: missing.append('tab:'+tab)
 for state in entry['states']:
  if re.sub(r'\s+','',state) not in compact: missing.append(state)
 if missing: failed.append((entry['file'],missing))
 rows.append('| '+p.parent.name+' | '+str(len(entry['interpolations']))+' | '+str(len(entry['actions']))+' | '+', '.join(entry['tabs'] or ['Overview added'])+' | '+('PASS' if not missing else 'FAIL')+' |')
print('Screens:',len(rows),'Passed:',len(rows)-len(failed),'Failed:',len(failed))
for path,missing in failed: print(path,missing)
Path('review/detail-preservation-checklist.md').write_text('# Detail presentation preservation checklist\n\nChecks original displayed expressions, action bindings, tab IDs and page-state bindings against the page and its presentational children. Technical ID labels now live in the shared disclosure; every original record ID remains an input binding. Date replacements are checked against the explicit field-to-relative-date migration ledger, including the original empty fallback. This is a source-level loss check, not a visual or runtime proof.\n\n| Screen | Original displayed expressions | Action bindings | Original tab IDs | Result |\n|---|---:|---:|---|---|\n'+'\n'.join(rows)+'\n',encoding='utf-8')
raise SystemExit(1 if failed else 0)
