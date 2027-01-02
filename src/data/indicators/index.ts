import { indicatorSchema, parseContent } from "@/lib/content/schemas";
import type { Indicator } from "@/types/indicator";
import japanRealGdp from "./japan-real-gdp.json";
import japanCpi from "./japan-cpi.json";
import japanCgpi from "./japan-cgpi.json";
import japanIndustrialProduction from "./japan-industrial-production.json";
import japanCapacityUtilization from "./japan-capacity-utilization.json";
import japanUnemploymentRate from "./japan-unemployment-rate.json";
import japanJobOffersRatio from "./japan-job-offers-ratio.json";
import japanRealWages from "./japan-real-wages.json";
import japanCashEarnings from "./japan-cash-earnings.json";
import japanHouseholdSpending from "./japan-household-spending.json";
import japanExports from "./japan-exports.json";
import japanCurrentAccount from "./japan-current-account.json";
import bojTankanDi from "./boj-tankan-di.json";
import usRealGdp from "./us-real-gdp.json";
import usCpi from "./us-cpi.json";
import usNonfarmPayroll from "./us-nonfarm-payroll.json";
import usFederalFundsRate from "./us-federal-funds-rate.json";
import usdJpy from "./usd-jpy.json";
import japanRealEffectiveExchangeRate from "./japan-real-effective-exchange-rate.json";
import japanImportPrices from "./japan-import-prices.json";
import japanImportEnergyPrices from "./japan-import-energy-prices.json";
import japanImportMetalPrices from "./japan-import-metal-prices.json";
import japanExportPrices from "./japan-export-prices.json";
import japanServicesProducerPrices from "./japan-services-producer-prices.json";
import japanNewLoanRate from "./japan-new-loan-rate.json";
import japanMoneyStock from "./japan-money-stock.json";
import bojTankanDiNonmanufacturing from "./boj-tankan-di-nonmanufacturing.json";
import bojTankanDiSmallManufacturing from "./boj-tankan-di-small-manufacturing.json";
import japanExportsMotorVehicles from "./japan-exports-motor-vehicles.json";
import japanExportsVehicleParts from "./japan-exports-vehicle-parts.json";
import japanExportsSemiconductors from "./japan-exports-semiconductors.json";
import japanExportsSemiconductorMachinery from "./japan-exports-semiconductor-machinery.json";
import japanExportsSteel from "./japan-exports-steel.json";
import japanExportsChemicals from "./japan-exports-chemicals.json";
import japanExportsAsia from "./japan-exports-asia.json";
import japanExportsNorthAmerica from "./japan-exports-north-america.json";
import japanExportsEurope from "./japan-exports-europe.json";
import japanImports from "./japan-imports.json";
import japanImportsMineralFuels from "./japan-imports-mineral-fuels.json";
import japanImportsFood from "./japan-imports-food.json";
import japanImportsMedicalProducts from "./japan-imports-medical-products.json";
import japanRetailSales from "./japan-retail-sales.json";
import japanRetailDepartmentStores from "./japan-retail-department-stores.json";
import japanRetailSupermarkets from "./japan-retail-supermarkets.json";
import japanRetailConvenienceStores from "./japan-retail-convenience-stores.json";
import japanHousingStarts from "./japan-housing-starts.json";
import japanHousingStartsOwner from "./japan-housing-starts-owner.json";
import japanHousingStartsRental from "./japan-housing-starts-rental.json";
import japanHousingStartsForSale from "./japan-housing-starts-for-sale.json";
import usTreasury10y from "./us-treasury-10y.json";
import usTreasury2y from "./us-treasury-2y.json";
import usUnemploymentRate from "./us-unemployment-rate.json";
import usIndustrialProduction from "./us-industrial-production.json";
import usRetailSales from "./us-retail-sales.json";
import usHousingStarts from "./us-housing-starts.json";
import usCorePcePrices from "./us-core-pce-prices.json";
import usWtiCrudeOil from "./us-wti-crude-oil.json";
import japanBankLending from "./japan-bank-lending.json";
import japanNominalGdp from "./japan-nominal-gdp.json";
import japanGdpDeflator from "./japan-gdp-deflator.json";
import japanPrivateConsumption from "./japan-private-consumption.json";
import japanBusinessInvestment from "./japan-business-investment.json";
import japanPublicInvestment from "./japan-public-investment.json";
import japanMachineryOrders from "./japan-machinery-orders.json";
import japanBusinessConditionsCoincident from "./japan-business-conditions-coincident.json";
import japanBusinessConditionsLeading from "./japan-business-conditions-leading.json";
import japanConsumerConfidence from "./japan-consumer-confidence.json";
import japanGovernmentBond10y from "./japan-government-bond-10y.json";
import usJobOpenings from "./us-job-openings.json";
import usInitialJoblessClaims from "./us-initial-jobless-claims.json";
import usAverageHourlyEarnings from "./us-average-hourly-earnings.json";
import usCapacityUtilization from "./us-capacity-utilization.json";
import usDurableGoodsOrders from "./us-durable-goods-orders.json";
import usRealConsumption from "./us-real-consumption.json";
import usNewHomeSales from "./us-new-home-sales.json";
import usRealYield10y from "./us-real-yield-10y.json";
import usInflationExpectations10y from "./us-inflation-expectations-10y.json";
import usYieldCurve from "./us-yield-curve.json";
import eurozoneRealGdp from "./eurozone-real-gdp.json";
import eurozoneConsumerPrices from "./eurozone-consumer-prices.json";
import oecdLeadingChina from "./oecd-leading-china.json";
import oecdLeadingG7 from "./oecd-leading-g7.json";

/**
 * The indicator snapshots (JCE-078 §4), regenerated monthly by the scripts
 * under scripts/indicators/ and parsed through the schema on load, like every
 * other content kind: a malformed snapshot fails the build instead of
 * rendering. fetch-indicators.py covers the series FRED republishes;
 * fetch-indicators-primary.py covers the Japanese series read from the
 * publisher's own distribution (JCE-107).
 */
export const indicators: Indicator[] = [
  japanRealGdp,
  japanCpi,
  japanCgpi,
  japanIndustrialProduction,
  japanCapacityUtilization,
  japanUnemploymentRate,
  japanJobOffersRatio,
  japanRealWages,
  japanCashEarnings,
  japanHouseholdSpending,
  japanExports,
  japanCurrentAccount,
  bojTankanDi,
  japanRealEffectiveExchangeRate,
  japanImportPrices,
  japanImportEnergyPrices,
  japanImportMetalPrices,
  japanExportPrices,
  japanServicesProducerPrices,
  japanNewLoanRate,
  japanMoneyStock,
  bojTankanDiNonmanufacturing,
  bojTankanDiSmallManufacturing,
  japanExportsMotorVehicles,
  japanExportsVehicleParts,
  japanExportsSemiconductors,
  japanExportsSemiconductorMachinery,
  japanExportsSteel,
  japanExportsChemicals,
  japanExportsAsia,
  japanExportsNorthAmerica,
  japanExportsEurope,
  japanImports,
  japanImportsMineralFuels,
  japanImportsFood,
  japanImportsMedicalProducts,
  japanRetailSales,
  japanRetailDepartmentStores,
  japanRetailSupermarkets,
  japanRetailConvenienceStores,
  japanHousingStarts,
  japanHousingStartsOwner,
  japanHousingStartsRental,
  japanHousingStartsForSale,
  usRealGdp,
  usCpi,
  usNonfarmPayroll,
  usFederalFundsRate,
  usdJpy,
  usTreasury10y,
  usTreasury2y,
  usUnemploymentRate,
  usIndustrialProduction,
  usRetailSales,
  usHousingStarts,
  usCorePcePrices,
  usWtiCrudeOil,
  japanBankLending,
  japanNominalGdp,
  japanGdpDeflator,
  japanPrivateConsumption,
  japanBusinessInvestment,
  japanPublicInvestment,
  japanMachineryOrders,
  japanBusinessConditionsCoincident,
  japanBusinessConditionsLeading,
  japanConsumerConfidence,
  japanGovernmentBond10y,
  usJobOpenings,
  usInitialJoblessClaims,
  usAverageHourlyEarnings,
  usCapacityUtilization,
  usDurableGoodsOrders,
  usRealConsumption,
  usNewHomeSales,
  usRealYield10y,
  usInflationExpectations10y,
  usYieldCurve,
  eurozoneRealGdp,
  eurozoneConsumerPrices,
  oecdLeadingChina,
  oecdLeadingG7,
].map((data) => parseContent(indicatorSchema, data, "src/data/indicators/*.json"));
