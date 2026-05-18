[Setup]
AppId={{6F2AFC6F-0B24-4DA5-A1A4-0A9D8F1B72C6}
AppName=RS Locacao Pro
AppVersion=0.0.1
AppPublisher=RS Locacao
DefaultDirName=C:\RSLocacao
DisableDirPage=no
DisableProgramGroupPage=no
DefaultGroupName=RS Locacao
OutputBaseFilename=RSLocacaoPro-Installer
OutputDir=..\..\dist-inno
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern

; Ícone do instalador
SetupIconFile=..\..\assets\app.ico

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos:"; Flags: unchecked

[Files]
; Copia tudo do app-image gerado pelo jpackage
Source: "..\..\dist-jpackage\RSLocacaoPro\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Dirs]
Name: "{app}\data"; Flags: uninsneveruninstall
Name: "{app}\fotos_equipamentos"; Flags: uninsneveruninstall

[Icons]
Name: "{group}\RS Locacao Pro"; Filename: "{app}\RSLocacaoPro.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\RS Locacao Pro"; Filename: "{app}\RSLocacaoPro.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
; Opcional: ao finalizar, já abre o sistema (ele abre o navegador automaticamente)
Filename: "{app}\RSLocacaoPro.exe"; Description: "Abrir RS Locacao Pro"; Flags: nowait postinstall skipifsilent

