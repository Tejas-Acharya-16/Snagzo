package com.snagzo.ops;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/** Structure rules, checked on every build. */
class ArchitectureTest {

  private static JavaClasses app;

  @BeforeAll
  static void importClasses() {
    app = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS).importPackages("com.snagzo.ops");
  }

  @Test
  void controllersTalkToServicesNeverToRepositories() {
    noClasses().that().haveSimpleNameEndingWith("Controller")
        .should().dependOnClassesThat().haveSimpleNameEndingWith("Repository")
        .check(app);
  }

  @Test
  void theCryptoCoreIsPlainJavaSoItCanBeAuditedOnItsOwn() {
    classes().that().resideInAPackage("..crypto..")
        .should().onlyDependOnClassesThat().resideInAnyPackage("java..", "javax..", "com.snagzo.ops.crypto..")
        .check(app);
  }

  @Test
  void featurePackagesHaveNoCycles() {
    slices().matching("com.snagzo.ops.(*)..").should().beFreeOfCycles().check(app);
  }

  @Test
  void onlyTheAiPackageTalksToTheModel() {
    noClasses().that().resideOutsideOfPackage("..ai..")
        .should().dependOnClassesThat().resideInAPackage("org.springframework.ai..")
        .check(app);
  }

  @Test
  void webLayerDoesNotLeakIntoTheDomain() {
    noClasses().that().resideInAnyPackage("..crypto..", "..catalog..", "..events..")
        .should().dependOnClassesThat().resideInAPackage("org.springframework.web..")
        .check(app);
  }
}
