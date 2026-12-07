FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY BotCode.csproj .
RUN dotnet restore BotCode.csproj
COPY Program.cs .
RUN dotnet publish BotCode.csproj -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
COPY --from=build /app .

VOLUME ["/data"]

ENV ASPNETCORE_URLS=http://+:8080 \
    BOT_DB_PATH=/data/bot.db
EXPOSE 8080

ENTRYPOINT ["dotnet", "BotCode.dll"]
