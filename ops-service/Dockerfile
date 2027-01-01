# syntax=docker/dockerfile:1.7
# Builds the back office as one image: the React app (ops-web) is compiled first and served by Spring Boot.
# Build from the repository root:  docker build -f ops-service/Dockerfile -t snagzo-ops .

FROM node:22-alpine AS web
WORKDIR /web
COPY ops-web/package.json ops-web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ops-web/ ./
RUN npm run build

FROM maven:3.10.2-eclipse-temurin-27 AS build
# Maven Central answers bursts with 429 Too Many Requests (a fresh CI runner has no cache): retry up to 8 times,
# 10 seconds apart unless the server says how long to wait.
ENV MAVEN_RETRY="-Daether.connector.http.retryHandler.count=8 -Daether.connector.http.retryHandler.interval=10000"
WORKDIR /src
COPY ops-service/pom.xml ./
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp $MAVEN_RETRY dependency:go-offline
COPY ops-service/src ./src
COPY --from=web /web/dist ./src/main/resources/static
# Tests run in CI (they need Docker for Testcontainers and the repo's shared contract files).
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp $MAVEN_RETRY -DskipTests package \
 && java -Djarmode=tools -jar target/ops-service.jar extract --layers --launcher --destination target/extracted

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app -H app
WORKDIR /app
# Layers ordered from least to most often changed, so a code change only rebuilds the last one.
COPY --from=build /src/target/extracted/dependencies/ ./
COPY --from=build /src/target/extracted/spring-boot-loader/ ./
COPY --from=build /src/target/extracted/snapshot-dependencies/ ./
COPY --from=build /src/target/extracted/application/ ./
USER app
EXPOSE 8080 8081
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError" \
    LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs
HEALTHCHECK --interval=15s --timeout=3s --start-period=40s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8081/actuator/health/readiness >/dev/null || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
