package com.snagzo.core;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

/** The business rules stay free of the web layer, the fit engine stays free of money, and the engines stay pure. */
class ArchitectureTest {
  static final JavaClasses CLASSES = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS).importPackages("com.snagzo.core");

  @Test
  void domainIgnoresWeb() {
    noClasses().that().resideInAnyPackage("..catalog..", "..pricing..", "..fit..", "..checkout..")
        .should().dependOnClassesThat().resideInAPackage("com.snagzo.core.web..").check(CLASSES);
  }

  @Test
  void fitNeverTouchesMoneyOrOrders() {
    noClasses().that().resideInAPackage("..fit..").should().dependOnClassesThat().resideInAnyPackage("..pricing..", "..checkout..").check(CLASSES);
  }

  @Test
  void enginesArePure() {
    noClasses().that().haveSimpleNameEndingWith("Engine").or().haveSimpleNameEndingWith("Placer").or().haveSimpleNameEndingWith("Estimator")
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.servlet..", "java.sql..").check(CLASSES);
  }
}
