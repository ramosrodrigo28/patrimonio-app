import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

// Este é o comando que faltava: ele pega o "App" e desenha dentro da div "root" do HTML
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)