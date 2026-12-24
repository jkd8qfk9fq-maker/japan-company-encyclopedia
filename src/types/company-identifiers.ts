/** JCE-359: what official registers say about a company beside its entry — a name it took since its filing, and its LEI. */
export interface CompanyIdentifiers {
  /** The name the EDINET code list prints now, where it is not the entry's. */
  currentName?: string;
  currentNameEn?: string;
  lei?: string;
}

export interface CompanyIdentifiersData {
  names: { source: string; asOf: string };
  lei: { source: string; asOf: string };
  companies: Record<string, CompanyIdentifiers>;
}
