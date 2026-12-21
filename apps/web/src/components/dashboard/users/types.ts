export interface RoleRef {
  id: string;
  name: string;
}

export interface GroupRef {
  id: number;
  name: string;
}

export interface StaffProfileSummary {
  employee_code: string;
  department: string;
  designation: string;
}

export interface UserItem {
  id: string;
  email: string;
  phone: string;
  first_name: string;
  last_name: string;
  full_name: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  created_at: string;
  last_login?: string | null;
  role: string;
  roles: string[];
  role_items?: RoleRef[];
  groups?: GroupRef[];
  group_ids?: number[];
  devices_count: number;
  total_devices_count?: number;
  active_sessions_count?: number;
  books_count?: number;
  orders_count?: number;
  staff_profile?: StaffProfileSummary | null;
}

export interface UserCounts {
  filtered: number;
  total: number;
  active: number;
  inactive?: number;
  staff: number;
  superuser: number;
  email_verified?: number;
  phone_verified?: number;
  devices: number;
  sessions: number;
  staff_profiles?: number;
  roles?: number;
  groups?: number;
  resets?: number;
  otp_pending?: number;
  max_devices_per_user?: number;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface RoleOption {
  id: string;
  name: string;
  description: string;
  is_system_role: boolean;
  is_protected_core?: boolean;
  users_count: number;
  capabilities?: string[];
  capabilities_count?: number;
  sample_users?: Array<{
    id: string;
    name: string;
    email: string;
    is_staff?: boolean;
  }>;
  created_at?: string | null;
}

export interface RoleCounts {
  total: number;
  filtered: number;
  system_roles: number;
  custom_roles: number;
  unassigned_roles: number;
  missing_descriptions: number;
  total_assignments: number;
  unique_assigned_users: number;
}

export interface CapabilityDef {
  id: string;
  label: string;
  module: string;
}

export interface RoleMemberItem {
  assignment_id: number;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  assigned_by: string;
  assigned_at?: string | null;
}

export interface RoleDetailData {
  role: RoleOption;
  members: RoleMemberItem[];
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
  capability_catalog: CapabilityDef[];
}

export interface PermissionOption {
  id: number;
  name: string;
  raw_name: string;
  codename: string;
  app_label: string;
  model: string;
  action?: "view" | "add" | "change" | "delete" | "other";
  group_count?: number;
  group_names?: string[];
}

export interface GroupMemberSummary {
  id: string;
  name: string;
  email: string;
  phone?: string;
  is_active?: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  employee_code?: string | null;
  department?: string | null;
}

export interface GroupOption {
  id: number;
  name: string;
  user_count: number;
  permission_count: number;
  permission_ids: number[];
  permissions: Array<{
    id: number;
    name: string;
    codename: string;
    app_label: string;
    action?: string;
  }>;
  app_breakdown?: Array<{ app_label: string; count: number }>;
  members_preview?: GroupMemberSummary[];
}

export interface GroupOverviewCounts {
  total_groups: number;
  total_permissions: number;
  unique_assigned_users: number;
  total_memberships: number;
  empty_groups: number;
  app_count: number;
}

export interface GroupAppModuleSummary {
  app_label: string;
  label_bn: string;
  perm_count: number;
  models_count: number;
}

export interface GroupPresetBlueprint {
  key: string;
  name: string;
  title_bn: string;
  description: string;
  permission_ids: number[];
  permission_count: number;
  already_exists: boolean;
  existing_group_id?: number | null;
}

export interface GroupDetailData {
  group: GroupOption;
  members: GroupMemberSummary[];
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
}

export interface DeviceItem {
  id: string;
  user_id: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  user_is_active?: boolean;
  user_is_staff?: boolean;
  user_is_superuser?: boolean;
  user_is_exempt?: boolean;
  device_name: string;
  device_type: string;
  device_fingerprint: string;
  user_agent?: string;
  slot_number: number;
  is_active: boolean;
  ip_address: string;
  registered_at: string;
  last_active_at?: string | null;
  active_sessions_count?: number;
  user_active_devices_count?: number;
  has_conflict?: boolean;
}

export interface DeviceCounts {
  filtered: number;
  total: number;
  active: number;
  locked: number;
  active_sessions: number;
  users_with_devices: number;
  users_at_limit: number;
  conflict_users: number;
  conflict_devices: number;
  max_devices_per_user: number;
  by_type: {
    WEB: number;
    ANDROID: number;
    IOS: number;
    [key: string]: number;
  };
}

export interface DeviceUserSummary {
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  is_staff: boolean;
  is_superuser?: boolean;
  is_exempt?: boolean;
  active_count: number;
  total_count: number;
  active_sessions_count: number;
  resets_count: number;
  has_conflict: boolean;
  devices: Array<{
    id: string;
    device_name: string;
    device_type: string;
    slot_number: number;
    is_active: boolean;
    ip_address: string;
    last_active_at?: string | null;
  }>;
}

export interface DeviceDetailData {
  device: DeviceItem;
  sessions: Array<{
    id: string;
    ip_address: string;
    is_revoked: boolean;
    is_expired: boolean;
    expires_at?: string | null;
    created_at?: string | null;
  }>;
  sibling_devices: Array<{
    id: string;
    device_name: string;
    device_type: string;
    slot_number: number;
    is_active: boolean;
    ip_address: string;
    last_active_at?: string | null;
  }>;
  reset_audits: Array<{
    id: string;
    reason: string;
    agent_email: string;
    ip_address: string;
    created_at?: string | null;
  }>;
}

export interface SessionItem {
  id: string;
  user_id: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  user_is_active?: boolean;
  user_is_staff?: boolean;
  user_is_superuser?: boolean;
  device_id?: string | null;
  device_name: string;
  device_type: string;
  device_slot?: number | null;
  device_is_active?: boolean | null;
  device_fingerprint?: string | null;
  ip_address: string;
  user_agent?: string;
  refresh_token_hash?: string;
  refresh_token_hash_short?: string;
  status?: "ACTIVE" | "REVOKED" | "EXPIRED";
  is_revoked: boolean;
  is_expired: boolean;
  is_expiring_soon?: boolean;
  is_current?: boolean;
  remaining_seconds?: number;
  expires_at?: string | null;
  created_at: string;
}

export interface SessionCounts {
  filtered: number;
  total: number;
  active: number;
  revoked: number;
  expired: number;
  expiring_soon: number;
  unique_users_active: number;
  unique_ips_active: number;
  staff_active: number;
  orphaned_or_locked_device: number;
  duplicate_device_sessions: number;
  multi_session_users: number;
  by_device_type: {
    WEB: number;
    ANDROID: number;
    IOS: number;
    UNLINKED: number;
    [key: string]: number;
  };
  token_lifetime_days: number;
}

export interface SessionUserSummary {
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  active_count: number;
  revoked_count: number;
  expired_count: number;
  total_count: number;
  unique_ips: string[];
  has_duplicate_device_session: boolean;
  has_locked_device_session: boolean;
  latest_login_at?: string | null;
  sessions: SessionItem[];
}

export interface SessionDetailData {
  session: SessionItem;
  user: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    is_active: boolean;
    is_staff: boolean;
    is_superuser: boolean;
    roles: string[];
    last_login?: string | null;
  };
  device?: {
    id: string;
    device_name: string;
    device_type: string;
    device_fingerprint: string;
    user_agent: string;
    ip_address: string;
    slot_number: number;
    is_active: boolean;
    registered_at?: string | null;
    last_active_at?: string | null;
  } | null;
  sibling_sessions: SessionItem[];
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
}

export interface OtpLogItem {
  id: string;
  recipient: string;
  email?: string | null;
  phone?: string | null;
  channel: "EMAIL" | "SMS" | "BOTH";
  purpose: string;
  code: string;
  code_masked: string;
  has_raw_code?: boolean;
  otp_code_hash?: string;
  otp_code_hash_short?: string;
  attempts: number;
  max_attempts?: number;
  status: "VERIFIED" | "PENDING" | "EXPIRED" | "FAILED";
  ip_address: string;
  remaining_seconds?: number;
  created_at: string;
  expires_at: string;
  is_consumed?: boolean;
}

export interface OtpCounts {
  filtered: number;
  total: number;
  verified: number;
  pending: number;
  expired: number;
  failed: number;
  by_channel: {
    EMAIL: number;
    SMS: number;
    BOTH: number;
    [key: string]: number;
  };
  by_purpose: {
    LOGIN: number;
    REGISTRATION: number;
    PASSWORD_RESET: number;
    DEVICE_SWAP: number;
    [key: string]: number;
  };
  rate_limit_policy: string;
  expiry_seconds: number;
  max_attempts: number;
  rate_limit_max: number;
  rate_limit_window_minutes: number;
}

export interface OtpGatewayInfo {
  email_provider: string;
  email_configured: boolean;
  smtp_source?: string;
  smtp_host?: string;
  smtp_port?: number;
  smtp_user?: string;
  smtp_from_email?: string;
  smtp_use_tls?: boolean;
  has_smtp_password?: boolean;
  sms_provider: string;
  sms_configured: boolean;
}

export interface OtpDetailData {
  otp: OtpLogItem;
  matched_user?: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    is_active: boolean;
    email_verified: boolean;
    phone_verified: boolean;
  } | null;
  recent_challenges: OtpLogItem[];
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
}

export interface ResetAuditItem {
  id: string;
  user_id?: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  user_is_active?: boolean;
  user_active_devices_count?: number;
  user_total_devices_count?: number;
  user_reset_count_30d?: number;
  user_reset_count_total?: number;
  is_repeat_suspect?: boolean;
  agent_id?: string | null;
  agent_email: string;
  agent_phone?: string;
  agent_name: string;
  agent_is_superuser?: boolean;
  agent_employee_code?: string | null;
  agent_department?: string | null;
  agent_designation?: string | null;
  reason: string;
  ip_address: string;
  user_agent?: string;
  user_agent_summary?: string;
  verification_mode?: "OTP_VERIFIED" | "STAFF_BYPASS";
  otp_verified_at?: string | null;
  created_at: string;
  integrity_digest?: string;
}

export interface ResetPolicy {
  allow_staff_reset: boolean;
  require_otp_verification: boolean;
  monthly_abuse_threshold: number;
  monthly_swap_limit?: number;
  require_reason_min_length: number;
  max_devices_per_user: number;
}

export interface ResetCounts {
  filtered: number;
  total: number;
  otp_verified: number;
  staff_bypass: number;
  today: number;
  last_7d: number;
  last_30d: number;
  unique_users: number;
  unique_agents: number;
  repeat_suspect_users: number;
  repeat_threshold: number;
  current_active_devices_total: number;
  current_locked_devices_total: number;
}

export interface ResetAgentOption {
  id: string;
  name: string;
  email: string;
  is_superuser: boolean;
  employee_code?: string | null;
  designation?: string | null;
  resets_count: number;
  last_reset_at?: string | null;
}

export interface ResetRepeatUserSummary {
  user_id: string;
  user_name: string;
  user_email: string;
  resets_30d: number;
  resets_total: number;
  active_devices_count: number;
  is_repeat_suspect: boolean;
  latest_at?: string | null;
}

export interface ResetLookupUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  active_devices_count: number;
  total_devices_count: number;
  active_sessions_count: number;
  resets_count_30d: number;
  resets_count_total: number;
  is_repeat_suspect: boolean;
  devices: Array<{
    id: string;
    device_name: string;
    device_type: string;
    slot_number: number;
    is_active: boolean;
    ip_address: string;
  }>;
}

export interface ResetAuditDetailData {
  reset: ResetAuditItem & { immutability_verified?: boolean };
  user: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    is_active: boolean;
    email_verified: boolean;
    phone_verified: boolean;
    last_login?: string | null;
    created_at?: string | null;
    active_sessions_count: number;
  };
  user_devices: Array<{
    id: string;
    device_name: string;
    device_type: string;
    slot_number: number;
    is_active: boolean;
    ip_address: string;
    registered_at?: string | null;
    last_active_at?: string | null;
  }>;
  user_recent_otps: Array<{
    id: string;
    channel: string;
    purpose: string;
    status: string;
    ip_address: string;
    created_at?: string | null;
  }>;
  user_reset_history: ResetAuditItem[];
  agent?: {
    id: string;
    full_name: string;
    email: string;
    phone: string;
    is_staff: boolean;
    is_superuser: boolean;
    employee_code?: string | null;
    department?: string | null;
    designation?: string | null;
    total_resets_performed: number;
  } | null;
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
}

export interface StaffProfileItem {
  id: string;
  user_id: string;
  name: string;
  first_name?: string;
  last_name?: string;
  email: string;
  phone: string;
  employee_code: string;
  department: string;
  designation: string;
  is_active?: boolean;
  is_staff?: boolean;
  is_superuser: boolean;
  email_verified?: boolean;
  phone_verified?: boolean;
  last_login?: string | null;
  roles?: Array<{ id: string; name: string }>;
  groups?: Array<{ id: number; name: string }>;
  resets_performed_count?: number;
  active_sessions_count?: number;
  devices_count?: number;
  created_at: string;
}

export interface StaffCounts {
  filtered: number;
  total: number;
  superusers: number;
  staff_only: number;
  active_staff: number;
  inactive_staff: number;
  departments_count: number;
  unprofiled_staff_count: number;
}

export interface StaffDepartmentSummary {
  department: string;
  count: number;
  superusers: number;
  active: number;
}

export interface StaffCandidateUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  has_staff_profile: boolean;
  employee_code?: string | null;
  department?: string | null;
}

export interface StaffDetailData {
  profile: StaffProfileItem;
  resets_performed: Array<{
    id: string;
    user_email: string;
    user_name: string;
    reason: string;
    ip_address: string;
    otp_verified_at?: string | null;
    created_at?: string | null;
  }>;
  sessions: Array<{
    id: string;
    device_name: string;
    ip_address: string;
    is_revoked: boolean;
    is_expired: boolean;
    created_at?: string | null;
  }>;
  audit_logs: Array<{
    id: string;
    action: string;
    resource_type: string;
    actor_email: string;
    ip_address: string;
    created_at?: string | null;
  }>;
  roles_options: Array<{ id: string; name: string }>;
  groups_options: Array<{ id: number; name: string }>;
}

export interface UserDetailData {
  user: {
    id: string;
    email: string;
    phone: string;
    first_name: string;
    last_name: string;
    is_active: boolean;
    is_staff: boolean;
    is_superuser: boolean;
    email_verified: boolean;
    phone_verified: boolean;
    created_at: string;
    last_login?: string | null;
    groups?: GroupRef[];
    group_ids?: number[];
    user_permission_ids?: number[];
  };
  devices: Array<{
    id: string;
    slot_number: number;
    device_name: string;
    device_type: string;
    device_fingerprint?: string;
    is_active: boolean;
    ip_address: string;
    last_active_at?: string | null;
    registered_at?: string | null;
  }>;
  roles: Array<{
    id?: string;
    role_id: string;
    role_name: string;
    assigned_by: string;
    assigned_at?: string | null;
  }>;
  sessions: Array<{
    id: string;
    device_name?: string;
    device_type?: string;
    ip_address: string;
    is_revoked: boolean;
    is_expired?: boolean;
    expires_at?: string | null;
    created_at?: string | null;
  }>;
  staff_profile?: {
    id: string;
    employee_code: string;
    department: string;
    designation: string;
    created_at?: string | null;
  } | null;
  reset_audits?: Array<{
    id: string;
    agent_email: string;
    reason: string;
    ip_address: string;
    created_at?: string | null;
  }>;
  entitlements?: Array<{
    id: string;
    ebook_id: string;
    ebook_title: string;
    status: string;
    granted_at?: string | null;
  }>;
  orders_summary?: {
    total_orders: number;
    completed_orders: number;
    total_spent: string;
  };
  recent_otps?: Array<{
    id: string;
    channel: string;
    purpose: string;
    code: string;
    is_consumed: boolean;
    attempts: number;
    expires_at?: string | null;
    created_at?: string | null;
  }>;
}

export interface UserRoleAllocationItem {
  id: string;
  user_id: string;
  user_email: string;
  user_phone: string;
  user_name: string;
  user_is_active: boolean;
  user_is_staff: boolean;
  user_is_superuser: boolean;
  role_id: string;
  role_name: string;
  role_is_system: boolean;
  role_capabilities_count: number;
  user_total_roles: number;
  assigned_by: string;
  assigned_by_name?: string;
  assigned_at?: string | null;
}

export interface UserRoleAllocationCounts {
  total_allocations: number;
  filtered: number;
  unique_users: number;
  super_admin_count: number;
  admin_staff_count: number;
  customer_count: number;
  custom_role_count: number;
  system_assigned_count: number;
}

export interface UserRoleCandidate {
  id: string;
  name: string;
  email: string;
  phone: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  roles: RoleRef[];
  already_has_role: boolean;
}

export interface UserRoleDetailData {
  allocation: {
    id: string;
    role_id: string;
    role_name: string;
    role_description: string;
    role_is_system: boolean;
    assigned_by: string;
    assigned_by_name: string;
    assigned_at?: string | null;
  };
  user: {
    id: string;
    name: string;
    email: string;
    phone: string;
    is_active: boolean;
    is_staff: boolean;
    is_superuser: boolean;
    email_verified: boolean;
    phone_verified: boolean;
    last_login?: string | null;
    created_at?: string | null;
  };
  user_all_roles: Array<{
    id: string;
    role_id: string;
    role_name: string;
    role_is_system: boolean;
    assigned_by: string;
    assigned_at?: string | null;
  }>;
  role_capabilities: CapabilityDef[];
  audit_logs: Array<{
    id: string;
    action: string;
    actor_email: string;
    ip_address: string;
    payload: Record<string, any>;
    created_at: string;
  }>;
}

export function toBengaliDigits(val: number | string): string {
  const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  return String(val).replace(/\d/g, (d) => bnDigits[Number(d)] ?? d);
}

export function formatBengaliDate(isoString?: string | null) {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString("bn-BD", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

export function formatBengaliRelativeTime(isoString?: string | null): string {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "-";
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return "এইমাত্র";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${toBengaliDigits(diffMin)} মিনিট আগে`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${toBengaliDigits(diffHour)} ঘণ্টা আগে`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 30) return `${toBengaliDigits(diffDay)} দিন আগে`;
    const diffMonth = Math.floor(diffDay / 30);
    return `${toBengaliDigits(diffMonth)} মাস আগে`;
  } catch {
    return "-";
  }
}

export function formatSessionRemaining(
  remainingSeconds?: number,
  isRevoked?: boolean,
  isExpired?: boolean
): string {
  if (isRevoked) return "রিভোকড";
  if (isExpired || !remainingSeconds || remainingSeconds <= 0) return "মেয়াদ শেষ";
  const mins = Math.floor(remainingSeconds / 60);
  if (mins < 60) return `${toBengaliDigits(Math.max(1, mins))} মি. বাকি`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${toBengaliDigits(hours)} ঘণ্টা বাকি`;
  const days = Math.floor(hours / 24);
  return `${toBengaliDigits(days)} দিন বাকি`;
}

export function getBackendOrigin(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
  try {
    return new URL(apiUrl).origin;
  } catch {
    return "http://localhost:8000";
  }
}
