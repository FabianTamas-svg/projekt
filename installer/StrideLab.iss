#define AppName "StrideLab"
#define AppVersion "1.0.0"
#define AppPublisher "StrideLab Team"
#define RootDir SourcePath

[Setup]
AppId={{A8D4B8B7-9E17-4DA7-9FD4-202609210001}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\StrideLab
DefaultGroupName=StrideLab
OutputDir={#RootDir}\output
OutputBaseFilename=StrideLab-Setup-{#AppVersion}
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#RootDir}\release\StrideLab.Desktop\*"; DestDir: "{app}\Desktop"; Flags: recursesubdirs ignoreversion
Source: "{#RootDir}\release\StrideLab.Console\*"; DestDir: "{app}\Console"; Flags: recursesubdirs ignoreversion
Source: "{#RootDir}\release\StrideLab.Backend\*"; DestDir: "{app}\Backend"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{group}\StrideLab Desktop"; Filename: "{app}\Desktop\StrideLab.Desktop.exe"; WorkingDir: "{app}\Desktop"
Name: "{group}\StrideLab Console"; Filename: "{app}\Console\StrideLab.Console.exe"; WorkingDir: "{app}\Console"
Name: "{group}\StrideLab Backend"; Filename: "{app}\Backend\StrideLab.Backend.exe"; WorkingDir: "{app}\Backend"
Name: "{commondesktop}\StrideLab Desktop"; Filename: "{app}\Desktop\StrideLab.Desktop.exe"; WorkingDir: "{app}\Desktop"

[Dirs]
Name: "{app}\Backend"

[Run]
Filename: "{app}\Backend\StrideLab.Backend.exe"; Description: "Start StrideLab C# Backend"; WorkingDir: "{app}\Backend"; Flags: nowait postinstall skipifsilent runhidden
Filename: "{app}\Desktop\StrideLab.Desktop.exe"; Description: "Start StrideLab Desktop"; WorkingDir: "{app}\Desktop"; Flags: nowait postinstall skipifsilent
