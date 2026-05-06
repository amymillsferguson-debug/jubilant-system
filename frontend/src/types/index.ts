// Authentication
export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: 'employee' | 'manager' | 'admin';
}

export interface AuthState {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  error: string | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  employeeId: string;
}

// Employee
export interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  employeeId: string;
  department?: string;
  phone?: string;
  centerForGuardianshipCertified: boolean;
  certificationDate: string;
  createdAt: string;
}

export interface ComplianceStatus {
  currentCycle: CEUCycle;
  ceuHoursEarned: number;
  ceuHoursRequired: number;
  isCompliant: boolean;
  daysUntilDeadline: number;
  status: 'compliant' | 'at-risk' | 'overdue';
}

// CEU Cycle
export interface CEUCycle {
  id: number;
  employeeId: number;
  cycleStartDate: string;
  cycleEndDate: string;
  totalCeusEarned: number;
  status: 'active' | 'completed' | 'overdue';
  isCurrent: boolean;
  createdAt: string;
}

// CEU Submission
export interface CEUSubmission {
  id: number;
  employeeId: number;
  ceuHours: number;
  provider: string;
  dateEarned: string;
  description?: string;
  submissionDate: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: number;
  reviewedAt?: string;
  rejectionReason?: string;
  reviewNotes?: string;
  documentation?: CEUDocumentation[];
}

export interface CEUDocumentation {
  id: number;
  submissionId: number;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  uploadedAt: string;
}

export interface CreateSubmissionPayload {
  ceuHours: number;
  provider: string;
  dateEarned: string;
  description?: string;
}

// Notification
export interface Notification {
  id: number;
  userId: number;
  type: 'submission_pending' | 'submission_approved' | 'submission_rejected' | 'deadline_approaching';
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: number;
  createdAt: string;
}

// API Response
export interface ApiResponse<T> {
  data: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

// Audit Log
export interface AuditLogEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: number;
  userId: number;
  userEmail?: string;
  details: any;
  createdAt: string;
}
