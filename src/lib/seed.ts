// Clearly fictional example data for trying the crew without your own CV.

export const SEED = {
  role: "Senior Data Engineer",
  company: "Lumenfold Logistics (fictional)",
  companyProfile: `Lumenfold Logistics is a fictional 400-person freight-tech company that matches shippers with regional carriers across Europe. We move 2M+ shipments a year and our pricing, ETA and carrier-matching models all run on our data platform. We're remote-first, care about pragmatic engineering and clear writing, and expect engineers to own their systems end to end, from design through on-call.`,
  jd: `Senior Data Engineer — Platform team

What you'll do
- Design and run streaming and batch pipelines (Kafka, Spark, Airflow) feeding our pricing and ETA models
- Own our dbt + Snowflake warehouse: modelling, testing, cost and performance
- Build data quality monitoring and lineage so analysts and ML engineers can trust the data
- Partner with ML engineers to productionise features for real-time models
- Mentor mid-level engineers and lead technical design reviews

What we're looking for
- 5+ years in data engineering
- Strong Python and SQL
- Production experience with Kafka or another streaming system
- Experience with dbt and a cloud data warehouse (Snowflake, BigQuery or Redshift)
- Infrastructure as code (Terraform) and AWS
- Clear written communication; experience leading projects across teams
Nice to have: logistics or marketplace domain, Great Expectations or similar data-quality tooling, Kubernetes`,
  cvText: `JORDAN QUILLBY (fictional example)
Data Engineer
jordan.quillby@example.com | +44 7700 900123 | Leeds, UK | linkedin.com/in/jordan-quillby-example

PROFILE
Data engineer with 6 years of experience building pipelines and warehouses. I like making data reliable and easy to use.

EXPERIENCE
Data Engineer — Parcelwise (fictional), Leeds | Mar 2021 – Present
- Responsible for the data pipelines that feed the delivery tracking dashboards
- Worked on moving our batch jobs from cron scripts to Airflow, about 60 DAGs in total
- Built Kafka consumers in Python to ingest courier GPS events into our S3 data lake
- Helped set up dbt for the analytics team and wrote a lot of the core models in Snowflake
- Was on the on-call rota for the data platform
- Mentored two junior engineers

Junior Data Engineer — Brightledger Finance (fictional), Manchester | Jul 2018 – Feb 2021
- Wrote SQL reports for the finance team
- Maintained Python ETL scripts that loaded bank transaction files into Postgres
- Reduced nightly load time from 5 hours to 1.5 hours by rewriting the slowest scripts
- Set up basic data validation checks that caught bad files before loading

EDUCATION
BSc Computer Science — University of Leeds | 2015 – 2018

SKILLS
Python, SQL, Airflow, Kafka, dbt, Snowflake, Postgres, AWS (S3, Lambda), Docker, Git
Terraform (basic)`,
};
