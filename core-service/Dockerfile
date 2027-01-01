# syntax=docker/dockerfile:1.7
# The Commerce Core as one small image. Build from the repository root (it packs the catalogue and shop rules):
#   docker build -f core-service/Dockerfile -t snagzo-core .
FROM maven:3.9-eclipse-temurin-21 AS build
# Maven Central answers bursts with 429 Too Many Requests (a fresh CI runner has no cache): retry up to 8 times,
# 10 seconds apart unless the server says how long to wait.
ENV MAVEN_RETRY="-Daether.connector.http.retryHandler.count=8 -Daether.connector.http.retryHandler.interval=10000"
WORKDIR /src/core-service
COPY core-service/pom.xml ./
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp $MAVEN_RETRY dependency:go-offline
COPY core-service/src ./src
COPY src/data/products.json /src/src/data/products.json
COPY contracts /src/contracts
# Tests run in CI (they need the shared contract files and a Postgres).
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp $MAVEN_RETRY -DskipTests package \
 && java -Djarmode=tools -jar target/core-service.jar extract --layers --launcher --destination target/extracted

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app -H app
WORKDIR /app
COPY --from=build /src/core-service/target/extracted/dependencies/ ./
COPY --from=build /src/core-service/target/extracted/spring-boot-loader/ ./
COPY --from=build /src/core-service/target/extracted/snapshot-dependencies/ ./
COPY --from=build /src/core-service/target/extracted/application/ ./
USER app
EXPOSE 8080 8081
# Small heap and fast start for a 512 MB free instance: class data sharing, tiered compile stops early, virtual threads.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError -XX:TieredStopAtLevel=1 -XX:+UseSerialGC -Xss512k" \
    LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs \
    SNAGZO_REQUIRE_EDGE=true
HEALTHCHECK --interval=15s --timeout=3s --start-period=40s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8081/actuator/health/readiness >/dev/null || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
