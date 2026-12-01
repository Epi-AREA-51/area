import { useState } from 'react'

export default function App() {
  const [user, setUser] = useState('')
  return (
    <main>
      <h1>AREA</h1>
      {user ? (
        <p>Signed in as {user}</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setUser(String(new FormData(e.currentTarget).get('email')))
          }}
        >
          <label>
            Email <input name="email" type="email" />
          </label>
          <label>
            Password <input name="password" type="password" />
          </label>
          <button>Sign in</button>
        </form>
      )}
    </main>
  )
}
