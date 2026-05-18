setx /M JAVA_HOME "C:\Program Files\Eclipse Adoptium\jdk-21.0.?.?"
setx /M PATH "%JAVA_HOME%\bin;%PATH%"#!/bin/sh
# ----------------------------------------------------------------------------
# Maven Wrapper startup script, version 3.3.2
# ----------------------------------------------------------------------------

MAVEN_PROJECTBASEDIR="$(cd "$(dirname "$0")" && pwd)"
WRAPPER_JAR="$MAVEN_PROJECTBASEDIR/.mvn/wrapper/maven-wrapper.jar"

if [ ! -f "$WRAPPER_JAR" ]; then
  echo "Missing Maven wrapper jar at $WRAPPER_JAR"
  echo "Please run this script once connected to the internet."
  exit 1
fi

exec java -classpath "$WRAPPER_JAR" "-Dmaven.multiModuleProjectDirectory=$MAVEN_PROJECTBASEDIR" org.apache.maven.wrapper.MavenWrapperMain "$@"

