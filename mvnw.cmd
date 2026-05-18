@REM ----------------------------------------------------------------------------
@REM Maven Wrapper startup batch script, version 3.3.2
@REM ----------------------------------------------------------------------------
@echo off
setlocal

set MAVEN_PROJECTBASEDIR=%~dp0
if "%MAVEN_PROJECTBASEDIR%"=="" set MAVEN_PROJECTBASEDIR=.
set MAVEN_PROJECTBASEDIR=%MAVEN_PROJECTBASEDIR:~0,-1%

set WRAPPER_JAR="%MAVEN_PROJECTBASEDIR%\.mvn\wrapper\maven-wrapper.jar"
set WRAPPER_PROPERTIES="%MAVEN_PROJECTBASEDIR%\.mvn\wrapper\maven-wrapper.properties"

if exist %WRAPPER_JAR% goto foundJar
echo Missing Maven wrapper jar at %WRAPPER_JAR%
echo Please run this script once connected to the internet.
exit /b 1

:foundJar
set JAVA_EXE=java
if not "%JAVA_HOME%"=="" set JAVA_EXE="%JAVA_HOME%\bin\java.exe"

@REM Auto-detect JAVA_HOME if missing (common on Windows)
if "%JAVA_HOME%"=="" (
  if exist "C:\Program Files\Java" (
    for /f "delims=" %%D in ('dir /b /ad "C:\Program Files\Java\jdk-21*" 2^>nul') do (
      set "JAVA_HOME=C:\Program Files\Java\%%D"
      goto javaHomeFound
    )
  )
)

:javaHomeFound
if not "%JAVA_HOME%"=="" set JAVA_EXE="%JAVA_HOME%\bin\java.exe"

%JAVA_EXE% -classpath %WRAPPER_JAR% "-Dmaven.multiModuleProjectDirectory=%MAVEN_PROJECTBASEDIR%" org.apache.maven.wrapper.MavenWrapperMain %*
exit /b %ERRORLEVEL%

