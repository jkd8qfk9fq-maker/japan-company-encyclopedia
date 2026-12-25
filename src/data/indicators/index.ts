import { indicatorSchema, parseContent } from "@/lib/content/schemas";
import type { Indicator } from "@/types/indicator";
import japanRealGdp from "./japan-real-gdp.json";
import japanCpi from "./japan-cpi.json";
import japanCgpi from "./japan-cgpi.json";
import japanIndustrialProduction from "./japan-industrial-production.json";
import japanUnemploymentRate from "./japan-unemployment-rate.json";
import japanJobOffersRatio from "./japan-job-offers-ratio.json";
import japanRealWages from "./japan-real-wages.json";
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
  japanUnemploymentRate,
  japanJobOffersRatio,
  japanRealWages,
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
].map((data) => parseContent(indicatorSchema, data, "src/data/indicators/*.json"));
