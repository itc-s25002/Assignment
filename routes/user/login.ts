import type { Request,Response} from 'express'
import {Router} from 'express'
import {body, validationResult, matchedData} from 'express-validator'
import {prisma} from '../../libs/prisma.ts'
import argon2 from 'argon2'

const router = Router()

router.post('/',
    body('email').trim().isEmail().withMessage("メールアドレスを入力してください"),
    body('password').trim().notEmpty().withMessage("パスワードを入力してください"),
    async (req: Request, res: Response) => {
      const errors = validationResult(req)
      if (!errors.isEmpty()) {
        return res.json({
          errors: errors.array().map(errors => ({
            name: errors.type === 'field' ? errors.path : 'unknown',
            reason: errors.msg
          }))
        })
      }

      const {email, password} = matchedData<{ email: string; password: string }>(req)
      const user = await prisma.user.findUnique({where: {email}})
      if (user === null) {
        // ユーザがnullということはメールアドレスが間違っている
        return res.json({
          title: 'Login',
          errors: [{msg: 'メールアドレスまたはパスワードが違います'}],  // セキュリティの観点でメールアドレスだけに言及しない
        })
      }

      // パスワードを検証する
      if (!await argon2.verify(user.password, password)) {
        // パスワードが違う
        return res.json({
          title: 'Login',
          errors: [{msg: 'メールアドレスまたはパスワードが違います'}]   // セキュリティの観点でパスワードだけに言及しない
        })
      }

      // ユーザ承認
      req.session.login = user

      // リダイレクト
      return res.json({
        msg: "OK"
      })
    })

export default router