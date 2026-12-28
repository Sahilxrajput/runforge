FROM runforge-base:latest

USER root

# Install Java 21 JDK.
RUN apk add --no-cache openjdk21-jdk

# Configure Java.
ENV JAVA_HOME=/usr/lib/jvm/java-21-openjdk
ENV PATH="${JAVA_HOME}/bin:${PATH}"

WORKDIR /workspace

# Execute user code as runner.
USER 10001:10001
