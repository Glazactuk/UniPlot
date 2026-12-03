export interface Assessment {
  kind?: 'current' | 'final'
  name: string
  weight: number | null
  scheduled_start: string | null
  scheduled_end: string | null
  grade: number | string | null
  grading_date: string | null
}

export interface Subject {
  name: string
  assessments: Assessment[]
}
