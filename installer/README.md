# StrideLab desktop release

This folder contains the reproducible desktop packaging files required for the submission package.

## Prerequisites

- .NET 10 SDK and Windows for building
- .NET 10 ASP.NET Core Runtime and .NET 10 Windows Desktop Runtime on the target PC (the release is framework-dependent)
- Node.js 22.13 or newer for the test runner and npm scripts
- Inno Setup 6 for compiling the `.exe` installer

## Build

From the repository root, run:

```powershell
.\installer\build-release.ps1
```

The script builds the Vue frontend, publishes the C# ASP.NET Core backend and both desktop clients into `installer/release`, copies the Vue build beside the backend, and creates `installer/StrideLab-Desktop-Release.zip`. When `iscc.exe` is available on `PATH`, it also creates `installer/output/StrideLab-Setup-1.0.0.exe`.

If Inno Setup is not on `PATH`, install it and run:

```powershell
iscc.exe installer/StrideLab.iss
```

The installer starts the C# backend before the WPF client. The installed Vue web frontend is served by that backend. The SQLite database is stored under the current user's LocalAppData folder; the source checkout continues to use `data/stridelab.sqlite`.
