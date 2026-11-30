using System.Reflection;
using FluentAssertions;
using MediatR;
using Microsoft.AspNetCore.Mvc;
using NetArchTest.Rules;
using Ticketing.Application;
using Ticketing.Domain.Common;
using Ticketing.WebApi.Controllers;

namespace Ticketing.ArchitectureTests;

public class ArchitectureTests
{
    private static readonly Assembly DomainAssembly = typeof(BaseEntity).Assembly;
    private static readonly Assembly ApplicationAssembly = typeof(DependencyInjection).Assembly;
    private static readonly Assembly WebApiAssembly = typeof(BaseApiController).Assembly;

    private const string ApplicationNamespace = "Ticketing.Application";
    private const string InfrastructureNamespace = "Ticketing.Infrastructure";
    private const string PersistenceNamespace = "Ticketing.Persistence";
    private const string WebApiNamespace = "Ticketing.WebApi";

    [Fact]
    public void Domain_Should_Not_HaveDependencyOn_OtherLayers()
    {
        var result = Types.InAssembly(DomainAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(
                ApplicationNamespace,
                InfrastructureNamespace,
                PersistenceNamespace,
                WebApiNamespace)
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    [Fact]
    public void Application_Should_Not_HaveDependencyOn_OuterLayers()
    {
        var result = Types.InAssembly(ApplicationAssembly)
            .ShouldNot()
            .HaveDependencyOnAny(
                InfrastructureNamespace,
                PersistenceNamespace,
                WebApiNamespace)
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    [Fact]
    public void Handlers_Should_ResideIn_FeaturesNamespace_And_FollowNamingConvention()
    {
        var result = Types.InAssembly(ApplicationAssembly)
            .That()
            .ImplementInterface(typeof(IRequestHandler<,>))
            .Or()
            .ImplementInterface(typeof(IRequestHandler<>))
            .Should()
            .ResideInNamespaceStartingWith("Ticketing.Application.Features")
            .And()
            .HaveNameEndingWith("Handler")
            .And()
            .BeSealed()
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    [Fact]
    public void Controllers_Should_Not_DependOn_DbContext_Or_Persistence()
    {
        var result = Types.InAssembly(WebApiAssembly)
            .That()
            .Inherit(typeof(ControllerBase))
            .ShouldNot()
            .HaveDependencyOnAny(
                PersistenceNamespace,
                "Microsoft.EntityFrameworkCore",
                "Ticketing.Application.Abstractions.IAppDbContext")
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    [Fact]
    public void Controllers_Should_Not_DependOn_DomainEntities()
    {
        var result = Types.InAssembly(WebApiAssembly)
            .That()
            .Inherit(typeof(ControllerBase))
            .ShouldNot()
            .HaveDependencyOn("Ticketing.Domain.Entities")
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    [Fact]
    public void DomainEntities_Should_Not_DependOn_Dtos()
    {
        var result = Types.InAssembly(DomainAssembly)
            .That()
            .ResideInNamespace("Ticketing.Domain.Entities")
            .ShouldNot()
            .HaveDependencyOn("Dtos")
            .GetResult();

        result.IsSuccessful.Should().BeTrue(FormatFailingTypes(result));
    }

    private static string FormatFailingTypes(TestResult result)
    {
        if (result.IsSuccessful || result.FailingTypeNames is null)
            return string.Empty;

        return "Kuralı ihlal eden sınıflar: " + string.Join(", ", result.FailingTypeNames);
    }
}
