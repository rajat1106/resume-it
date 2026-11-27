// Skill vocabulary for literal (keyword) matching, the way older ATS and recruiter boolean
// searches work. Two relations, deliberately different:
//   SYNONYMS  – same thing, different spelling. Counts both ways (K8s ⇄ Kubernetes).
//   IMPLIES   – a narrower tool is evidence of the broader skill, never the reverse
//               (Jenkins ⇒ CI/CD, but "CI/CD" on a CV is not evidence of Jenkins).
// Matching is case-insensitive on word boundaries. Extend freely.

export const SYNONYMS: Record<string, string[]> = {
  // Languages
  javascript: ["js", "ecmascript", "es6"],
  typescript: ["ts"],
  python: ["python3"],
  "c++": ["cpp"],
  "c#": ["csharp", "c sharp"],
  golang: ["go"],
  "objective-c": ["objective c", "objc"],
  sql: ["structured query language"],
  bash: ["shell scripting"],
  // Web & app
  react: ["react.js", "reactjs"],
  "next.js": ["nextjs", "next js"],
  "node.js": ["nodejs", "node js"],
  "vue.js": ["vue", "vuejs"],
  angular: ["angularjs", "angular.js"],
  fastapi: ["fast api"],
  "spring boot": ["springboot"],
  ".net": ["dotnet", ".net core", "asp.net"],
  "rest api": ["restful", "restful api", "rest apis", "restful services", "restful apis"],
  html: ["html5"],
  css: ["css3"],
  // Data & ML
  "apache kafka": ["kafka"],
  "apache spark": ["spark"],
  "apache flink": ["flink"],
  "apache airflow": ["airflow"],
  dbt: ["data build tool"],
  bigquery: ["google bigquery", "big query"],
  redshift: ["amazon redshift", "aws redshift"],
  etl: ["elt", "extract transform load", "extract, transform, load", "extract, transform and load"],
  "data pipelines": ["data pipeline", "data pipelining"],
  "data warehouse": ["data warehousing", "dwh", "edw"],
  "data lake": ["lakehouse", "data lakehouse"],
  "data modeling": ["data modelling", "dimensional modeling", "dimensional modelling"],
  "data quality": ["data validation", "data quality checks", "data observability"],
  "data lineage": ["lineage"],
  "scikit-learn": ["sklearn", "scikit learn"],
  pytorch: ["torch"],
  "machine learning": ["ml"],
  "deep learning": ["neural networks"],
  "natural language processing": ["nlp"],
  "large language models": ["llm", "llms"],
  "generative ai": ["genai", "gen ai"],
  mlops: ["ml ops"],
  "a/b testing": ["ab testing", "a/b tests", "split testing"],
  "power bi": ["powerbi"],
  looker: ["lookml"],
  excel: ["microsoft excel", "ms excel"],
  "data analysis": ["data analytics"],
  "data visualization": ["data visualisation"],
  statistics: ["statistical analysis", "statistical modeling", "statistical modelling"],
  // Databases
  postgresql: ["postgres", "psql"],
  mongodb: ["mongo"],
  elasticsearch: ["elastic search"],
  dynamodb: ["dynamo db"],
  "sql server": ["mssql", "microsoft sql server"],
  // Cloud & DevOps
  aws: ["amazon web services"],
  gcp: ["google cloud", "google cloud platform"],
  azure: ["microsoft azure"],
  kubernetes: ["k8s"],
  "infrastructure as code": ["iac"],
  "ci/cd": ["cicd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"],
  microservices: ["micro-services", "microservice architecture"],
  linux: ["gnu/linux"],
  // Security
  cybersecurity: ["cyber security", "information security", "infosec"],
  "penetration testing": ["pentesting", "pen testing", "pentest"],
  // Product, business & ops
  "project management": ["programme management", "program management"],
  "product management": ["product manager", "product owner"],
  "stakeholder management": ["stakeholder engagement", "managing stakeholders", "stakeholder communication"],
  "requirements gathering": ["requirements analysis", "requirements elicitation", "gathering requirements"],
  "business process modeling": ["business process modelling", "process modeling", "process modelling", "process mapping"],
  "digital transformation": ["business transformation"],
  "business analysis": ["business analyst"],
  "financial modeling": ["financial modelling"],
  "lean six sigma": ["six sigma"],
  communication: ["communication skills", "written communication", "verbal communication"],
  leadership: ["team leadership", "people management"],
  mentoring: ["mentorship", "mentored", "mentor"],
  "cross-functional collaboration": ["cross-functional", "cross functional", "cross-team"],
  "problem solving": ["problem-solving"],
  // Design & marketing
  "ux design": ["user experience design", "ux/ui", "ui/ux"],
  seo: ["search engine optimization", "search engine optimisation"],
  "google analytics": ["ga4"],
};

export const IMPLIES: Record<string, string[]> = {
  "apache kafka": ["kafka streams", "kafka connect", "confluent"],
  "apache spark": ["pyspark", "spark sql", "spark streaming"],
  "data quality": ["great expectations", "monte carlo", "soda", "dbt tests"],
  "data lineage": ["openlineage", "datahub", "amundsen"],
  hadoop: ["hdfs", "mapreduce", "hive"],
  "data warehouse": ["snowflake", "bigquery", "redshift", "synapse"],
  "data pipelines": ["airflow", "dagster", "prefect", "dbt"],
  "machine learning": ["scikit-learn", "tensorflow", "pytorch", "xgboost"],
  "deep learning": ["tensorflow", "pytorch", "keras"],
  "data visualization": ["tableau", "power bi", "looker", "dashboards", "dashboard"],
  sql: ["postgresql", "mysql", "sql server", "t-sql", "pl/sql", "bigquery sql"],
  cloud: ["aws", "gcp", "azure"],
  kubernetes: ["eks", "gke", "aks", "openshift"],
  containers: ["docker", "podman", "kubernetes"],
  "infrastructure as code": ["terraform", "cloudformation", "pulumi", "ansible"],
  "ci/cd": ["github actions", "gitlab ci", "jenkins", "circleci", "argo cd"],
  git: ["github", "gitlab", "bitbucket"],
  "version control": ["git", "github", "gitlab"],
  serverless: ["aws lambda", "lambda", "cloud functions"],
  monitoring: ["prometheus", "grafana", "datadog", "splunk", "new relic"],
  crm: ["salesforce", "hubspot", "dynamics 365"],
  erp: ["sap", "oracle erp", "netsuite"],
  agile: ["scrum", "kanban", "sprint planning", "safe"],
  "project management": ["pmp", "prince2", "jira"],
  spreadsheets: ["excel", "google sheets"],
  leadership: ["led a team", "managed a team", "team lead"],
  "data analysis": ["pandas", "sql", "excel"],
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‐-―]/g, "-")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const SYN_TO_CANON = new Map<string, string>();
for (const [canon, syns] of Object.entries(SYNONYMS)) {
  SYN_TO_CANON.set(canon, canon);
  for (const a of syns) if (!SYN_TO_CANON.has(norm(a))) SYN_TO_CANON.set(norm(a), canon);
}

/** All surface forms that count as evidence for this JD term. */
export function formsOf(term: string): string[] {
  const t = norm(term);
  const canon = SYN_TO_CANON.get(t) ?? t;
  const syns = (SYNONYMS[canon] ?? []).map(norm);
  const narrower = (IMPLIES[canon] ?? []).flatMap((n) => [norm(n), ...(SYNONYMS[n] ?? []).map(norm)]);
  // Very short forms (go, ts, ml…) only count when they're literally the JD's term, to avoid false hits.
  return [...new Set([t, canon, ...syns, ...narrower])].filter((f) => f.length > 2 || f === t);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const re = (f: string, flags = "i") => new RegExp(`(?<![a-z0-9+#])${esc(f)}(?![a-z0-9+#])`, flags);

/** The first form of the term found in the text (whole words only), or null. */
export function containsTerm(text: string, term: string): string | null {
  const hay = norm(text);
  for (const f of formsOf(term)) if (re(f).test(hay)) return f;
  return null;
}

/** How many times the term (or an accepted form) appears. */
export function countTerm(text: string, term: string): number {
  const hay = norm(text);
  return formsOf(term).reduce((n, f) => n + (hay.match(re(f, "gi")) ?? []).length, 0);
}

/** Every known skill (canonical names) mentioned in a text, via the same matching rules. */
export function skillsIn(text: string): string[] {
  const terms = new Set([...Object.keys(SYNONYMS), ...Object.keys(IMPLIES), ...Object.values(IMPLIES).flat()]);
  return [...terms].filter((t) => containsTerm(text, t));
}
