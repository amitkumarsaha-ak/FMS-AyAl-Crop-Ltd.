export type UserRole = 'Admin' | 'Front Desk Officer' | 'Corporate User';

export interface User {
  id: number;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  officeId?: number | null;
  officeName?: string | null;
  officeIds?: number[];
  officeNames?: string[];
  status: 'Active' | 'Disabled';
  createdAt?: string;
}

export interface Floor {
  id: number;
  floorNumber: number;
  label: string;
  description: string | null;
}

export interface Office {
  id: number;
  floorNumber: number;
  companyName: string;
  contactPerson: string;
  contactPhone: string;
  suiteNumber: string;
  status: 'Active' | 'Inactive';
  availableCardsCount?: number;
  totalCardsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface VisitorCard {
  id: number;
  cardNumber: string;
  cardSeq?: number | null;
  officeId?: number | null;
  status: 'Available' | 'In-Use' | 'Lost';
  updatedAt?: string;
}

export interface Visitor {
  id: number;
  fullName: string;
  phone: string;
  designationCompany: string;
  purposeOfVisit: string;
  floorNumber: number;
  officeId: number;
  officeName: string;
  suiteNumber: string;
  cardId: number;
  cardNumber: string;
  cardSeq?: number | null;
  checkInAt: string;
  checkOutAt: string | null;
  status: 'Checked-In' | 'Checked-Out';
  addedByUserId: number;
  addedByName: string;
  checkedOutByName: string | null;
}

export type KpiMetricKey =
  | 'today_checkin'
  | 'today_checkout'
  | 'currently_inside'
  | 'today_total'
  | 'weekly'
  | 'monthly'
  | 'all_time';

export interface FloorStackItem {
  floorNumber: number;
  label: string;
  activeOfficesCount: number;
  insideVisitorsCount: number;
  officeNames: string[];
}

export interface QuietOfficeItem {
  id: number;
  companyName: string;
  floorNumber: number;
  suiteNumber: string;
}

export interface DashboardStats {
  kpis: {
    todayCheckIn: number;
    todayCheckOut: number;
    currentlyInside: number;
    todayTotal: number;
    weeklyVisitors: number;
    monthlyVisitors: number;
    allTimeTotal: number;
  };
  building: {
    totalFloors: number;
    activeOffices: number;
    availableCards: number;
    totalCards: number;
  };
  floorStack?: FloorStackItem[];
  quietOffices?: {
    noVisitorsToday: QuietOfficeItem[];
    noCardsAssigned: QuietOfficeItem[];
  };
}
