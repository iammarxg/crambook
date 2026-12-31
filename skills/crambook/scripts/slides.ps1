# Reads PowerPoint files with PowerPoint itself (Windows). Also opens old .ppt files.
#   pwsh slides.ps1 <folder with slides> <output folder>
# Writes text\<name>.txt with "## Slide 4" headings, and a picture of every slide in pages\<name>\04.png
param([Parameter(Mandatory)][string]$Source, [Parameter(Mandatory)][string]$Output)
$decks = @(Get-ChildItem $Source -File -Recurse | Where-Object { $_.Extension -in '.ppt', '.pptx' -and $_.Name -notlike '~$*' })
if (-not $decks) { "No .ppt or .pptx files in $Source, so there is nothing to do here."; exit }
$Output = (New-Item -ItemType Directory -Force $Output).FullName
New-Item -ItemType Directory -Force "$Output\text", "$Output\pages" | Out-Null
$powerpoint = New-Object -ComObject PowerPoint.Application
function Get-ShapeText($shape) {
  if ($shape.HasTable) { foreach ($row in 1..$shape.Table.Rows.Count) { (1..$shape.Table.Columns.Count | ForEach-Object { $shape.Table.Cell($row, $_).Shape.TextFrame.TextRange.Text }) -join ' | ' } }
  elseif ($shape.Type -eq 6) { foreach ($item in $shape.GroupItems) { if ($item.HasTextFrame -and $item.TextFrame.HasText) { '[in a figure] ' + $item.TextFrame.TextRange.Text } } }
  elseif ($shape.HasTextFrame -and $shape.TextFrame.HasText) { $shape.TextFrame.TextRange.Text -replace "`r", "`n" }
  elseif ($shape.Type -in 13, 7) { '[picture: look at the page image]' }
}
$used = @{}                                                     # the keys of a hashtable don't tell Lecture1 from lecture1, and neither does Windows
$decks | ForEach-Object {
  $name = $_.BaseName -replace '[^\w-]+', '_'
  while ($used.ContainsKey($name)) { $name += '_2' }
  $used[$name] = $true
  $deck = $powerpoint.Presentations.Open($_.FullName, -1, 0, 0)      # read-only, no window
  New-Item -ItemType Directory -Force "$Output\pages\$name" | Out-Null
  $lines = foreach ($slide in $deck.Slides) {
    "`n## Slide $($slide.SlideIndex)"
    foreach ($shape in $slide.Shapes) { Get-ShapeText $shape }
    if ($slide.HasNotesPage) { foreach ($shape in $slide.NotesPage.Shapes) { if ($shape.Type -eq 14 -and $shape.PlaceholderFormat.Type -eq 2 -and $shape.TextFrame.HasText) { '[notes] ' + $shape.TextFrame.TextRange.Text } } }
    $slide.Export("$Output\pages\$name\$($slide.SlideIndex.ToString('d' + [Math]::Max(2, "$($deck.Slides.Count)".Length))).png", 'PNG', 960, 720)
  }
  [IO.File]::WriteAllText("$Output\text\$name.txt", ($lines -join "`n"))
  "$name : $($deck.Slides.Count) slides"
  $deck.Close()
}
if ($powerpoint.Presentations.Count -eq 0) { $powerpoint.Quit() }
