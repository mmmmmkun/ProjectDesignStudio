# 仅操控本脚本生成的新样本，以专用 Excel 进程验证实际文件往返。
$ErrorActionPreference='Stop'
$dir=Join-Path $env:TEMP ('studio-excel-'+[guid]::NewGuid().ToString('N'))
$dir
node ..\Tests\exchange.cjs make $dir
if($LASTEXITCODE){throw 'fixture failed'}
$excel=$null
$book=$null
try{
 $excel=New-Object -ComObject Excel.Application
 $excel.Visible=$false
 $excel.DisplayAlerts=$false
 $excel.AutomationSecurity=3
 $book=$excel.Workbooks.Open((Join-Path $dir 'fixture.xlsx'),0,$false)
 $sheet=$book.Worksheets.Item(1)
 Write-Output $sheet.Name
 $sheet.Cells.Item(2,6).Value2=[double]17
 $sheet.Cells.Item(2,9).NumberFormat='yyyy-mm-dd'
 $sheet.Cells.Item(2,9).Value2=[double]([DateTime]::new(2026,12,13).ToOADate())
 $book.SaveAs((Join-Path $dir 'edited.xlsx'),51)
 $sheet.Cells.Item(3,6).Formula='=2+1'
 $book.SaveAs((Join-Path $dir 'reject.xlsx'),51)
} finally {
 if($book){$book.Close($false);[void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($book)}
 if($excel){$excel.Quit();[void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)}
}
node ..\Tests\exchange.cjs check $dir