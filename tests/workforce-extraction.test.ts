import { describe, expect, it } from "vitest";
import { workforceFigures } from "../scripts/research/evidence-pack.mjs";

/**
 * 【従業員の状況】（提出会社の状況）, JCE-038. The headcount element is shared with the group's, so its context is what
 * keeps the group's number out; tenure stays in the units the filing printed.
 */

const row = (element: string, context: string, value: string | number) => ({
  要素ID: `jpcrp_cor:${element}`,
  項目名: element,
  コンテキストID: context,
  単位: "",
  値: String(value),
});
const about = (name: string) => `${name}InformationAboutReportingCompanyInformationAboutEmployees`;
const own = "CurrentYearInstant_NonConsolidatedMember";

describe("workforceFigures", () => {
  it("takes the filing company's headcount, salary and tenure", () => {
    const rows = [
      row("NumberOfEmployees", "CurrentYearInstant", 380_000),
      row("NumberOfEmployees", own, 70_000),
      row(about("AverageAnnualSalary"), own, 8_950_000),
      row(about("AverageLengthOfServiceYears"), own, 15.3),
    ];
    expect(workforceFigures(rows)).toEqual({
      employees: 70_000,
      averageAnnualSalary: 8_950_000,
      averageTenureYears: 15.3,
      averageTenureMonths: null,
      averageAgeYears: null,
      averageAgeMonths: null,
      femaleManagerRatio: null,
      maleChildcareLeaveRatio: null,
      maleChildcareLeaveMethod: null,
      genderWageGapRatio: null,
    });
  });

  it("keeps years and months apart when the filing prints 「15年3ヶ月」", () => {
    const rows = [row(about("AverageLengthOfServiceYears"), own, 15), row(about("AverageLengthOfServiceMonths"), own, 3)];
    expect(workforceFigures(rows)).toMatchObject({ averageTenureYears: 15, averageTenureMonths: 3 });
  });

  it("never takes the group's headcount for a filer that consolidates", () => {
    expect(workforceFigures([row("NumberOfEmployees", "CurrentYearInstant", 380_000)]).employees).toBeNull();
  });

  it("takes the plain headcount for a filer with no consolidated statements", () => {
    expect(workforceFigures([row("NumberOfEmployees", "CurrentYearInstant", 120)], true).employees).toBe(120);
  });

  it("ignores prior years and segment contexts, and drops a value tagged twice with different numbers", () => {
    const rows = [
      row(about("AverageAnnualSalary"), "Prior1YearInstant_NonConsolidatedMember", 8_000_000),
      row("NumberOfEmployees", `${own}_jpcrp030000-asr_E00000-000AutomotiveReportableSegmentMember`, 50_000),
      row(about("AverageLengthOfServiceYears"), own, 15.3),
      row(about("AverageLengthOfServiceYears"), own, 16.1),
    ];
    expect(workforceFigures(rows)).toMatchObject({ employees: null, averageAnnualSalary: null, averageTenureYears: null, averageTenureMonths: null });
  });

  it("leaves out a salary read in the wrong unit, never rescaling it (2026-11-19: ten entries, 4,950千円 read as 4,950 or as 5,247,000,000)", () => {
    for (const wrong of [4_950, 6_132, 5_247_000_000, 8_759_000_000]) {
      expect(workforceFigures([row(about("AverageAnnualSalary"), own, wrong)]).averageAnnualSalary).toBeNull();
    }
    // A holding company with three staff prints 35,175,984円 in 円: inside the range, kept as printed.
    expect(workforceFigures([row(about("AverageAnnualSalary"), own, 35_175_984)]).averageAnnualSalary).toBe(35_175_984);
  });

  it("takes 平均年齢 and the 人的資本開示 ratios of the 提出会社 as printed fractions (JCE-261)", () => {
    const rows = [
      row(about("AverageAgeYears"), own, 40.5),
      row("RatioOfFemaleEmployeesInManagerialPositionsMetricsOfReportingCompany", own, 0.039),
      row(
        "AllEmployeesCalculatedBasedOnProvisionsOfArticle714Item1OfOrdinanceForEnforcementOfActOnChildcareLeaveCaregiverLeaveAndOtherMeasuresForTheWelfareOfWorkersCaringForChildrenOrOtherFamilyMembersRatioOfMaleEmployeesTakingChildcareLeaveMetricsOfReportingCompany",
        own,
        0.79,
      ),
      row("AllEmployeesDifferencesInWagesBetweenMaleAndFemaleEmployeesMetricsOfReportingCompany", own, 0.67),
      // The 正規/非正規 splits and the 連結子会社 rows are different figures and stay out.
      row("RegularEmployeesDifferencesInWagesBetweenMaleAndFemaleEmployeesMetricsOfReportingCompany", own, 0.668),
      row("RatioOfFemaleEmployeesInManagerialPositionsMetricsOfConsolidatedSubsidiaries", "CurrentYearInstant_Row1Member", 0.028),
    ];
    expect(workforceFigures(rows)).toMatchObject({
      averageAgeYears: 40.5,
      femaleManagerRatio: 0.039,
      maleChildcareLeaveRatio: 0.79,
      maleChildcareLeaveMethod: "childcare-leave",
      genderWageGapRatio: 0.67,
    });
  });

  it("keeps the childcare-leave basis the filer used, and drops ratios tagged as percents (JCE-261)", () => {
    const item2 = row(
      "AllEmployeesCalculatedBasedOnProvisionsOfArticle714Item2OfOrdinanceForEnforcementOfActOnChildcareLeaveCaregiverLeaveAndOtherMeasuresForTheWelfareOfWorkersCaringForChildrenOrOtherFamilyMembersRatioOfMaleEmployeesTakingChildcareLeaveMetricsOfReportingCompany",
      own,
      0.943,
    );
    expect(workforceFigures([item2])).toMatchObject({ maleChildcareLeaveRatio: 0.943, maleChildcareLeaveMethod: "childcare-leave-etc" });
    // 3.9 for 3.9% is a tagging scale error: left out, never rescaled.
    expect(
      workforceFigures([row("RatioOfFemaleEmployeesInManagerialPositionsMetricsOfReportingCompany", own, 3.9)]).femaleManagerRatio,
    ).toBeNull();
    expect(workforceFigures([row(about("AverageAgeYears"), own, 405)]).averageAgeYears).toBeNull();
  });
});
