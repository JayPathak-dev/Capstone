export interface Project {
  id: string;
  project_code: string;
  project_name: string;
  sector: string;
  department: string;
  region: string;
  implementing_agency: string;
  approved_budget: number;
  revised_budget?: number | null;
  actual_expenditure: number;
  current_physical_progress: number;
  current_financial_progress: number;
  planned_start_date: string;
  expected_completion_date: string;
  project_status: string;
  current_risk_score: number;
  current_risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  predicted_delay_days: number;
  forecast_final_cost: number;
  latest_alert?: string | null;
}

export interface ProgressUpdate {
  id: string;
  project_id: string;
  reporting_date: string;
  planned_progress: number;
  actual_progress: number;
  cumulative_expenditure: number;
  reported_issues?: string | null;
  data_source: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  milestone_name: string;
  planned_date: string;
  actual_date?: string | null;
  status: 'PENDING' | 'ON_TRACK' | 'DELAYED' | 'COMPLETED' | 'MISSED';
  completion_percentage: number;
  order_index: number;
}

export interface Alert {
  id: string;
  project_id: string;
  project_code?: string;
  project_name?: string;
  sector?: string;
  alert_type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  description: string;
  evidence?: Record<string, any>;
  recommended_action: string;
  status: 'NEW' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED';
  created_at: string;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
  resolution_notes?: string | null;
}

export interface RiskFactor {
  factor: string;
  description: string;
  impact: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface RiskDetail {
  project_id: string;
  project_code: string;
  project_name: string;
  approved_budget: number;
  actual_expenditure: number;
  forecast_final_cost: number;
  forecast_cost_variance: number;
  predicted_delay_days: number;
  cost_overrun_probability: number;
  delay_probability: number;
  risk_score: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  model_version: string;
  is_fallback: boolean;
  explanation: {
    top_factors: RiskFactor[];
    recommended_actions: string[];
    metrics: Record<string, any>;
  };
}

export interface SectorMetric {
  sector: string;
  count: number;
  approved_budget: number;
  actual_expenditure: number;
  avg_physical_progress: number;
  avg_risk_score: number;
  high_risk_count: number;
}

export interface RegionMetric {
  region: string;
  count: number;
  approved_budget: number;
  actual_expenditure: number;
  avg_risk_score: number;
}

export interface MonthlyTrend {
  month: string;
  planned_progress: number;
  actual_progress: number;
  expenditure: number;
}

export interface DashboardSummary {
  total_projects: number;
  high_critical_risk_projects: number;
  predicted_cost_overrun_projects: number;
  predicted_delay_projects: number;
  total_approved_budget: number;
  total_revised_budget: number;
  total_actual_expenditure: number;
  total_forecast_final_cost: number;
  net_cost_variance: number;
  average_physical_progress: number;
  average_financial_progress: number;
  risk_distribution: {
    low: number;
    moderate: number;
    high: number;
    critical: number;
  };
  sector_breakdown: SectorMetric[];
  region_breakdown: RegionMetric[];
  recent_alerts: Alert[];
  monthly_trends: MonthlyTrend[];
}

export interface PeerProject {
  project_id: string;
  project_code: string;
  project_name: string;
  sector: string;
  region: string;
  approved_budget: number;
  actual_expenditure: number;
  physical_progress: number;
  financial_progress: number;
  risk_score: number;
  risk_level: string;
  predicted_delay_days: number;
  similarity_score: number;
}

export interface BenchmarkingData {
  target_project: PeerProject;
  cohort_count: number;
  cohort_avg_budget: number;
  cohort_avg_progress: number;
  cohort_avg_risk_score: number;
  cohort_avg_delay_days: number;
  cohort_cost_overrun_rate: number;
  similar_projects: PeerProject[];
}

export interface ChatReferencedProject {
  project_id: string;
  project_code: string;
  project_name: string;
  sector: string;
  risk_score: number;
  risk_level: string;
}

export interface DocumentSource {
  document_id: string;
  document_name: string;
  document_type: string;
  page_number?: number | null;
  section_heading?: string | null;
  excerpt: string;
  project_id?: string | null;
  similarity_score: number;
}

export interface DataReference {
  source_type: string;
  label: string;
  project_id?: string | null;
  project_code?: string | null;
  details: Record<string, any>;
}

export interface PredictionReference {
  model_name: string;
  project_id?: string | null;
  project_code?: string | null;
  summary: string;
  metrics: Record<string, any>;
}

export interface ChatResponse {
  response: string;
  answer?: string;
  conversation_id: string;
  project_id?: string | null;
  tools_used: string[];
  referenced_projects: ChatReferencedProject[];
  sources?: DocumentSource[];
  data_references?: DataReference[];
  prediction_references?: PredictionReference[];
  suggested_followups: string[];
  model?: string;
  status?: string;
  intent?: string | null;
  ollama_available?: boolean;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources: DocumentSource[];
  data_references: DataReference[];
  prediction_references: PredictionReference[];
  tools_used: string[];
  model_name?: string | null;
  status: string;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  project_id?: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  project_id?: string | null;
  created_at: string;
  updated_at: string;
  messages: ConversationMessage[];
}

export interface RagDocument {
  id: string;
  filename: string;
  file_ext: string;
  file_size_bytes: number;
  document_type: string;
  project_id?: string | null;
  access_level: string;
  uploaded_by: string;
  indexing_status: 'PENDING' | 'INDEXED' | 'OCR_REQUIRED' | 'FAILED';
  chunk_count: number;
  page_count: number;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssistantStatus {
  backend_status: string;
  ollama_connected: boolean;
  ollama_base_url: string;
  configured_model: string;
  model_available: boolean;
  available_models: string[];
  embedding_model: string;
  embedding_available: boolean;
  vector_store_type: string;
  vector_store_ready: boolean;
  total_indexed_vectors: number;
  total_documents: number;
  indexed_documents: number;
  ocr_required_documents: number;
  failed_documents: number;
  error_detail?: string | null;
}

export type ProjectStage = 'Proposed' | 'Planning' | 'Ongoing' | 'Near Completion';
export type VulnerabilityCategory = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface VulnerabilityAssessmentInput {
  project_name: string;
  project_sector: string;
  project_category?: string;
  department?: string;
  state?: string;
  region?: string;
  implementing_agency?: string;
  project_description?: string;
  project_stage: ProjectStage;
  linked_project_id?: string;

  approved_budget?: number;
  revised_budget?: number;
  expenditure_to_date?: number;
  funding_source?: string;
  funding_availability_status?: string;
  previous_budget_revisions?: number;
  estimated_remaining_cost?: number;

  planned_start_date?: string;
  actual_start_date?: string;
  original_completion_deadline?: string;
  revised_completion_deadline?: string;
  planned_physical_progress?: number;
  actual_physical_progress?: number;
  financial_progress?: number;
  completed_milestones_count?: number;
  delayed_milestones_count?: number;
  upcoming_milestone_dates?: string[];

  land_acquisition_status?: string;
  environmental_clearance_status?: string;
  regulatory_approval_status?: string;
  contractor_availability?: string;
  labour_availability?: string;
  material_availability?: string;
  equipment_availability?: string;
  technical_complexity?: string;
  utility_relocation_requirements?: string;
  interdepartmental_dependencies?: string;

  weather_exposure?: string;
  natural_disaster_exposure?: string;
  supply_chain_dependencies?: string;
  inflation_material_price_exposure?: string;
  geographic_accessibility?: string;
  local_implementation_constraints?: string;
  other_reported_challenges?: string;

  generate_alert_if_eligible?: boolean;
}

export interface ContributingRiskFactor {
  rank: number;
  factor: string;
  dimension: string;
  contribution_points: number;
  shap_value?: number | null;
  attribution_method: string;
  submitted_field: string;
  submitted_value: string;
  evidence: string;
  severity: string;
}

export interface VulnerabilityDimensionBreakdown {
  cost_vulnerability: number;
  schedule_vulnerability: number;
  milestone_vulnerability: number;
  implementation_vulnerability: number;
  resource_funding_vulnerability: number;
}

export interface VulnerabilityRecommendation {
  id?: string;
  priority: string;
  dimension: string;
  title: string;
  action_description: string;
  trigger_factor: string;
  supporting_evidence: string;
  llm_contextualization?: string | null;
}

export interface SectorBenchmarkComparison {
  reference_sector: string;
  sample_size: number;
  sector_avg_risk_score: number;
  sector_high_risk_share_pct: number;
  score_difference_from_sector: number;
  percentile_estimate: number;
  similar_projects: Array<{
    project_id: string;
    project_code: string;
    project_name: string;
    region: string;
    approved_budget: number;
    risk_score: number;
    risk_level: string;
    predicted_delay_days: number;
  }>;
}

export interface VulnerabilityAssessmentResponse {
  id: string;
  assessment_code: string;
  project_key: string;
  linked_project_id?: string | null;
  parent_assessment_id?: string | null;
  project_name: string;
  project_sector: string;
  project_category?: string | null;
  department?: string | null;
  state?: string | null;
  region?: string | null;
  implementing_agency?: string | null;
  project_description?: string | null;
  project_stage: ProjectStage;
  assessment_version: number;
  assessed_by: string;
  assessed_role: string;
  assessed_at: string;

  overall_score: number;
  vulnerability_category: VulnerabilityCategory;
  dimension_scores: VulnerabilityDimensionBreakdown;

  cost_overrun_probability?: number | null;
  expected_final_cost?: number | null;
  schedule_delay_probability?: number | null;
  expected_delay_days?: number | null;
  milestone_failure_probability?: number | null;

  model_version: string;
  assessment_method: string;
  methodology_label: string;
  is_preliminary: boolean;
  calibration_status: string;

  data_completeness: number;
  confidence_level: string;
  confidence_notes?: string | null;

  top_factors: ContributingRiskFactor[];
  evidence: Record<string, any>;
  data_quality_warnings: string[];
  recommendations: VulnerabilityRecommendation[];
  sector_benchmark?: SectorBenchmarkComparison | null;
  input_snapshot: Record<string, any>;

  previous_score_delta?: number | null;
  trend_direction?: string | null;
  generated_alert_id?: string | null;
}

export interface VulnerabilityAssessmentSummaryItem {
  id: string;
  assessment_code: string;
  project_key: string;
  linked_project_id?: string | null;
  project_name: string;
  project_sector: string;
  region?: string | null;
  project_stage: ProjectStage;
  assessment_version: number;
  overall_score: number;
  vulnerability_category: VulnerabilityCategory;
  model_version: string;
  assessment_method: string;
  is_preliminary: boolean;
  data_completeness: number;
  confidence_level: string;
  previous_score_delta?: number | null;
  trend_direction?: string | null;
  assessed_by: string;
  assessed_at: string;
}

export interface ProjectAssessmentHistoryResponse {
  project_key: string;
  project_name: string;
  linked_project_id?: string | null;
  total_assessments: number;
  latest_score: number;
  earliest_score: number;
  net_change: number;
  overall_trend: string;
  assessments: VulnerabilityAssessmentSummaryItem[];
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  user_id: string;
  username: string;
  full_name: string;
  role: 'GOVERNMENT_OFFICIAL' | 'PROJECT_MANAGER' | 'ADMIN' | 'AUDITOR';
  department: string;
}
