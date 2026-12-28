
import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Protected, ShellLayout } from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Register, Recovery } from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import TopicRoadmap from './pages/TopicRoadmap.jsx';
import Roadmap from './pages/Roadmap.jsx';
import ProblemDetail from './pages/ProblemDetail.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Profile from './pages/Profile.jsx';
import PublicProfile from './pages/PublicProfile.jsx';
import Admin from './pages/Admin.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {

  // Wake up the Render backend when CodeTrail opens
  useEffect(() => {
    fetch('/api/health', {
      cache: 'no-store'
    })
      .then(response => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
      })
      .catch(error => {
        console.warn('Backend warm-up failed:', error);
      });
  }, []);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<Recovery />} />
      <Route path="/reset-password" element={<Recovery reset />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ShellLayout />}>
        <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="/admin" element={<Protected admin><Admin /></Protected>} />
        {/* these pages work for guests too (the server decides what they may see) */}
        <Route path="/roadmap" element={<Roadmap />} />
        <Route path="/learning-roadmap" element={<TopicRoadmap />} />
        <Route path="/problems/:id" element={<ProblemDetail />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/u/:username" element={<PublicProfile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
