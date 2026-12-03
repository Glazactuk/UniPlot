import { useMemo } from 'react'

import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { useAcademicData } from './hooks/useAcademicData'
import { useToday } from './hooks/useToday'
import { Automats } from './pages/Automats'
import { Dashboard } from './pages/Dashboard'
import { Subjects } from './pages/Subjects'
import { Deadlines } from './pages/Deadlines'
import { BarsImport } from './pages/BarsImport'
import { rankSubjects } from './utils/planner'

export default function App() {
  const { subjects, attendance, revision, connection, sync, setAttendance, loadDemo } = useAcademicData()
  const today = useToday()
  const priorities = useMemo(() => rankSubjects(subjects ?? [], attendance, today), [subjects, attendance, today])
  return <Layout today={today}>
    <Routes>
      <Route path="/" element={<>
        <Dashboard subjects={subjects} today={today} priorities={priorities} connection={connection} sync={() => sync(true)} />
      </>} />
      <Route path="/automats" element={<Automats key={revision} priorities={priorities} attendance={attendance} setAttendance={setAttendance} />} />
      <Route path="/subjects" element={<Subjects subjects={subjects} />} />
      <Route path="/deadlines" element={<Deadlines subjects={subjects} today={today} connection={connection} sync={() => sync(true)} />} />
      <Route path="/import" element={<BarsImport connection={connection} sync={sync} loadDemo={loadDemo} />} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  </Layout>
}
