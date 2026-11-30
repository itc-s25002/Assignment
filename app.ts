import type {NextFunction, Request, Response} from 'express'
import express from 'express'
import debugModule from 'debug'
import path from 'node:path'
import logger from 'morgan'
import cookieParser from 'cookie-parser'
import session from 'express-session'
import createError, {HttpError} from 'http-errors'

import registerRouter from './routes/user/register.ts'
import loginRouter from './routes/user/login.ts'
import changeRouter from './routes/user/change.ts'
import topicRouter from './routes/topic.ts'

const app = express()

const debug = debugModule('app:server')

// Application settings
app.set('views', path.join(__dirname, 'views'))
app.set('view engine', 'pug')

app.use(logger('dev'))
app.use(express.json())
app.use(express.urlencoded({extended: false}))
app.use(cookieParser())
app.use(express.static(path.join(__dirname, 'public')))
app.use(session({
  secret: 'secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 60 * 60 * 1000,
  },
}))

// register routes
app.use('/register',registerRouter)
app.use('/login',loginRouter)
app.use('/change',changeRouter)
app.use('/topic',topicRouter)

// catch 404 and forward to error handler
app.use(async (_req: Request, _res: Response, next: NextFunction) => {
  next(createError(404))
})

// error handler
app.use(async (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  let status = 500
  if (err instanceof HttpError) {
    status = err.status || 500
    res.locals.title = `${status}: ${err.message}`
    res.locals.error = req.app.get('env') === 'development' && status >= 500 ? err : {}
  }

  res.status(status)
  res.render('error')
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => {
  debug(`Listening on port ${port}`)
})