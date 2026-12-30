package com.snagzo.core;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/** The business rules stay free of the web layer, and the fit engine stays free of money. */
@AnalyzeClasses(packages = "com.snagzo.core", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

  @ArchTest
  static final ArchRule domainIgnoresWeb = noClasses().that().resideInAnyPackage("..catalog..", "..pricing..", "..fit..")
      .should().dependOnClassesThat().resideInAPackage("..web..");

  @ArchTest
  static final ArchRule fitNeverTouchesMoney = noClasses().that().resideInAPackage("..fit..")
      .should().dependOnClassesThat().resideInAPackage("..pricing..");

  @ArchTest
  static final ArchRule enginesArePure = noClasses().that().haveSimpleNameEndingWith("Engine")
      .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.servlet..");
}
