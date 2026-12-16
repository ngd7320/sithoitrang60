Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
batPath = """" & appDir & "\MoPhanMemBanSi.bat"""
shell.Run batPath, 0, False
