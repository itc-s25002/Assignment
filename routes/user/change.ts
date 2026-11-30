import type { Request,Response} from 'express'
import {Router} from 'express'
import {body, validationResult, matchedData} from 'express-validator'
import {prisma} from '../../libs/prisma.ts'
import argon2 from 'argon2'

const router = Router()

router.post('/',
  body('email').trim().isEmail().withMessage('Emailはメールアドレス形式'),
  body('password').trim().isLength({min: 8}).withMessage('Passwordは8文字'),
  body('name').trim().isLength({max:15}).withMessage('nameは15文字まで'),
  async (req: Request, res: Response) => {
    const errors = validationResult(req)
    const sessionUser = req.session.login

    if (!errors.isEmpty()) {
      return res.json({
        errors: errors.array().map(errors => ({
          name: errors.type === 'field' ? errors.path : 'unknown',
          reason: errors.msg
        }))
      })
    }

    if(!sessionUser) {
      return res.json({
        success: false,
        msg: "ログインしてください"
      })
    }

    const { email, password,name } =
      matchedData<{ email: string; password: string,name: string }>(req)

    try {
      const existingUser = await prisma.user.findUnique({
        where: { email },
      })

      if (existingUser && existingUser.id !== sessionUser?.id) {
        return res.status(409).json({
          success: false,
          message: 'このメールアドレスは既に登録されています。',
        })
      }

      const hashedPassword = await argon2.hash(password)

      const user = await prisma.user.update({
        where: {
          id: sessionUser.id
        },
        data: {
          email,
          password:hashedPassword,
          name,
        },
        select: {
          id: true,
          email: true,
          password: true,
          name: true,
        }
      })

      sessionUser.email = user.email
      sessionUser.password = user.password

      return res.status(201).json({
        message: 'ユーザー登録に成功しました。',
      })
    } catch (error) {
      console.error(error)

      return res.status(500).json({
        success: false,
        message: 'ユーザー登録に失敗しました。',
      })
    }
  },
)

export default router