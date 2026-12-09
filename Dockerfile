FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY ["BiletlemeSistemi.sln", "./"]
COPY ["Directory.Build.props", "./"]
COPY ["src/Ticketing.Domain/Ticketing.Domain.csproj", "src/Ticketing.Domain/"]
COPY ["src/Ticketing.Application/Ticketing.Application.csproj", "src/Ticketing.Application/"]
COPY ["src/Ticketing.Persistence/Ticketing.Persistence.csproj", "src/Ticketing.Persistence/"]
COPY ["src/Ticketing.Infrastructure/Ticketing.Infrastructure.csproj", "src/Ticketing.Infrastructure/"]
COPY ["src/Ticketing.WebApi/Ticketing.WebApi.csproj", "src/Ticketing.WebApi/"]

RUN dotnet restore "src/Ticketing.WebApi/Ticketing.WebApi.csproj"

COPY src/ src/
WORKDIR "/src/src/Ticketing.WebApi"
RUN dotnet publish "Ticketing.WebApi.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

COPY --from=build /app/publish .
ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet Ticketing.WebApi.dll"]
