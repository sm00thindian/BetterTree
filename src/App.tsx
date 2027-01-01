import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { TreeProvider, useTree } from './state/TreeContext'
import { Layout } from './components/Layout'
import { ImportPage } from './pages/ImportPage'
import { Overview } from './pages/Overview'
import { Logo } from './components/Logo'

const TreePage = lazy(() => import('./pages/TreePage').then((m) => ({ default: m.TreePage })))
const PeoplePage = lazy(() => import('./pages/PeoplePage').then((m) => ({ default: m.PeoplePage })))
const PersonPage = lazy(() => import('./pages/PersonPage').then((m) => ({ default: m.PersonPage })))
const RelatedPage = lazy(() => import('./pages/RelatedPage').then((m) => ({ default: m.RelatedPage })))
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })))
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })))
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })))
const MediaPage = lazy(() => import('./pages/MediaPage').then((m) => ({ default: m.MediaPage })))
const SourcesPage = lazy(() => import('./pages/SourcesPage').then((m) => ({ default: m.SourcesPage })))
const TreesPage = lazy(() => import('./pages/TreesPage').then((m) => ({ default: m.TreesPage })))
const BookPage = lazy(() => import('./pages/BookPage').then((m) => ({ default: m.BookPage })))
const FactsPage = lazy(() => import('./pages/FactsPage').then((m) => ({ default: m.FactsPage })))
const CensusPage = lazy(() => import('./pages/CensusPage').then((m) => ({ default: m.CensusPage })))
const SocietiesPage = lazy(() => import('./pages/SocietiesPage').then((m) => ({ default: m.SocietiesPage })))
const TimelinePage = lazy(() => import('./pages/TimelinePage').then((m) => ({ default: m.TimelinePage })))

function Splash() {
  return (
    <div className="aurora flex h-full items-center justify-center">
      <div className="animate-pulse">
        <Logo size={48} />
      </div>
    </div>
  )
}

function Routed() {
  const { tree, loading } = useTree()
  if (loading) return <Splash />
  if (!tree)
    return (
      <Routes>
        <Route path="*" element={<ImportPage />} />
      </Routes>
    )
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/import" element={<ImportPage />} />
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="tree/:id?" element={<TreePage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="person/:id" element={<PersonPage />} />
          <Route path="related" element={<RelatedPage />} />
          <Route path="map" element={<MapPage />} />
          <Route path="timeline" element={<TimelinePage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="media" element={<MediaPage />} />
          <Route path="sources" element={<SourcesPage />} />
          <Route path="facts" element={<FactsPage />} />
          <Route path="census" element={<CensusPage />} />
          <Route path="societies" element={<SocietiesPage />} />
          <Route path="trees" element={<TreesPage />} />
          <Route path="book/:id?" element={<BookPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <TreeProvider>
      <HashRouter>
        <Routed />
      </HashRouter>
    </TreeProvider>
  )
}
