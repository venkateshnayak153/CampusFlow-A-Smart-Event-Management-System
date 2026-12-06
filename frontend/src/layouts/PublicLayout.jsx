import { Outlet } from 'react-router-dom'
import { Box } from '@mui/material'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'

export default function PublicLayout() {
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <Box component="main" sx={{ flex: 1 }}><Outlet /></Box>
      <Footer />
    </Box>
  )
}
