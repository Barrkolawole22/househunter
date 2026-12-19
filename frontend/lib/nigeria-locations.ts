// Reference data: all 36 Nigerian states + the FCT.
// Used as the manual fallback when a poster's device denies/lacks GPS access,
// so location entry still covers the whole country, not just Lagos.
//
// TODO: once the backend is available, this can be swapped for a
// GET /api/reference/states call if the list ever needs to move server-side —
// but as static, near-never-changing reference data, shipping it in the
// frontend bundle is the simpler and more correct call for now.

export interface NigeriaState {
  name: string;
  region:
    | "North Central"
    | "North East"
    | "North West"
    | "South East"
    | "South South"
    | "South West";
}

export const NIGERIA_STATES: NigeriaState[] = [
  { name: "Abia", region: "South East" },
  { name: "Adamawa", region: "North East" },
  { name: "Akwa Ibom", region: "South South" },
  { name: "Anambra", region: "South East" },
  { name: "Bauchi", region: "North East" },
  { name: "Bayelsa", region: "South South" },
  { name: "Benue", region: "North Central" },
  { name: "Borno", region: "North East" },
  { name: "Cross River", region: "South South" },
  { name: "Delta", region: "South South" },
  { name: "Ebonyi", region: "South East" },
  { name: "Edo", region: "South South" },
  { name: "Ekiti", region: "South West" },
  { name: "Enugu", region: "South East" },
  { name: "Federal Capital Territory", region: "North Central" },
  { name: "Gombe", region: "North East" },
  { name: "Imo", region: "South East" },
  { name: "Jigawa", region: "North West" },
  { name: "Kaduna", region: "North West" },
  { name: "Kano", region: "North West" },
  { name: "Katsina", region: "North West" },
  { name: "Kebbi", region: "North West" },
  { name: "Kogi", region: "North Central" },
  { name: "Kwara", region: "North Central" },
  { name: "Lagos", region: "South West" },
  { name: "Nasarawa", region: "North Central" },
  { name: "Niger", region: "North Central" },
  { name: "Ogun", region: "South West" },
  { name: "Ondo", region: "South West" },
  { name: "Osun", region: "South West" },
  { name: "Oyo", region: "South West" },
  { name: "Plateau", region: "North Central" },
  { name: "Rivers", region: "South South" },
  { name: "Sokoto", region: "North West" },
  { name: "Taraba", region: "North East" },
  { name: "Yobe", region: "North East" },
  { name: "Zamfara", region: "North West" },
];
