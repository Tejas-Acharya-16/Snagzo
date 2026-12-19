package com.snagzo.ops;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;

/** Structure rules, checked on every build. */
@AnalyzeClasses(packages = "com.snagzo.ops", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

  /** Controllers talk to services; only services touch repositories. */
  @ArchTest
  static final ArchRule controllersDoNotUseRepositories = noClasses()
      .that().haveSimpleNameEndingWith("Controller")
      .should().dependOnClassesThat().haveSimpleNameEndingWith("Repository");

  /** The crypto core is plain Java, so it can be tested and reused anywhere (and audited on its own). */
  @ArchTest
  static final ArchRule cryptoIsPlainJava = classes()
      .that().resideInAPackage("..crypto..")
      .should().onlyDependOnClassesThat().resideInAnyPackage("java..", "javax..", "com.snagzo.ops.crypto..");

  /** Feature packages may use each other only one way: no cycles. */
  @ArchTest
  static final ArchRule noPackageCycles = slices().matching("com.snagzo.ops.(*)..").should().beFreeOfCycles();

  /** Nothing outside the AI package calls the model directly. */
  @ArchTest
  static final ArchRule onlyTheGatewayTalksToTheModel = noClasses()
      .that().resideOutsideOfPackage("..ai..")
      .should().dependOnClassesThat().resideInAPackage("org.springframework.ai..");
}
