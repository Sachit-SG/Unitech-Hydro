"""Read-only typed XLSX extraction. No source workbook edits or formula evaluation."""
import hashlib,json,re,sys
from pathlib import Path
from collections import Counter
from openpyxl import load_workbook

def extract(path):
    source=Path(path)
    if source.stat().st_size > 10_000_000: raise ValueError("Workbook is too large for this importer")
    from zipfile import ZipFile
    with ZipFile(source) as archive:
        if sum(x.file_size for x in archive.infolist()) > 50_000_000: raise ValueError("Workbook expands beyond the import limit")
    book=load_workbook(source,read_only=True,data_only=False,keep_links=False)
    cached=load_workbook(source,read_only=True,data_only=True,keep_links=False)
    if len(book.worksheets)!=1: raise ValueError("Expected one shareholder worksheet")
    sheet=book.worksheets[0]
    if sheet.max_column!=4 or sheet.max_row>50_001: raise ValueError("Unexpected worksheet dimensions")
    headers=[re.sub(r"[^a-z]","",str(c.value or "").lower()) for c in next(sheet.iter_rows(min_row=1,max_row=1))]
    if headers!=['sno','name','shareqty','amount']: raise ValueError("Expected S.no, Name, Share Qty, Amount columns")
    records=[];totals=[];serials=set()
    for number,row in enumerate(sheet.iter_rows(min_row=2),2):
        serial,name,shares,amount=(c.value for c in row)
        if all(v is None for v in (serial,name,shares,amount)): continue
        if serial is None and name is None and row[2].data_type=='f' and row[3].data_type=='f':
            totals.append(number);continue
        if any(c.data_type=='f' for c in row): raise ValueError(f"Data row {number} contains a formula")
        if type(serial) is not int or serial<1 or serial in serials: raise ValueError(f"Invalid or duplicate serial at row {number}")
        if not isinstance(name,str): raise ValueError(f"Missing name at row {number}")
        name=re.sub(r"\s+"," ",name.strip())
        if not name or len(name)>120 or re.search(r"[\x00-\x1f\x7f]",name): raise ValueError(f"Invalid name at row {number}")
        if type(shares) is not int or shares<0 or type(amount) is not int or amount<0: raise ValueError(f"Invalid numeric data at row {number}")
        serials.add(serial);records.append(dict(serial=serial,sourceRow=number,name=name,shares=shares,amount=amount))
    if not records or len(totals)!=1: raise ValueError("Expected shareholder rows and one total row")
    total_row=totals[0];last=total_row-1
    if total_row!=sheet.max_row or sheet.cell(total_row,3).value!=f'=SUM(C2:C{last})' or sheet.cell(total_row,4).value!=f'=C{total_row}*100': raise ValueError("Unrecognized total formulas; review the workbook")
    share_total=sum(x['shares'] for x in records);amount_total=sum(x['amount'] for x in records)
    cache=cached[sheet.title]
    if cache.cell(total_row,3).value!=share_total or cache.cell(total_row,4).value!=amount_total: raise ValueError("Cached totals do not reconcile to source rows")
    names=Counter(x['name'].casefold() for x in records)
    return dict(sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),sheet=sheet.title,recordCount=len(records),duplicateNameGroups=sum(n>1 for n in names.values()),shareTotal=share_total,amountTotal=amount_total,records=records)

if __name__=='__main__':
    try:
        result=extract(sys.argv[1])
        if '--summary' in sys.argv: result={k:v for k,v in result.items() if k!='records'}
        print(json.dumps(result,ensure_ascii=False))
    except Exception as error:
        print(f'Import inspection failed: {error}',file=sys.stderr);sys.exit(1)
