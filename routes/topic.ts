import {Router} from 'express'
import {body, validationResult, matchedData} from 'express-validator'
import {prisma} from '../libs/prisma.ts'

const router = Router()

router.use(async (req,res,next)=>{
  const sessionUser = req.session.login
  if (!sessionUser){
    return res.status(400).json({
      success: false,
      msg: "ログインしてください"
    })
  }
  next()
})
router.get('/',async (req,res,next)=>{
  const topics = await prisma.topic.findMany({
    orderBy:[
      {createdAt: 'desc'},
    ],
    include: {
      author: true,
    }
  })

  const posts = await prisma.post.findMany({
    orderBy:[
      {createdAt: 'desc'},
    ],
    include: {
      contributor: true
    }
  })
  res.json({
    title: 'Posts',
    topics,
    posts,
  })
})

router.post('/create',
  body('title').trim().notEmpty(),
  body('msg').trim().notEmpty(),
  async (req,res,next)=>{
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({
      errors: errors.array().map(errors => ({
        name: errors.type === 'field' ? errors.path : 'unknown',
        reason: errors.msg
      }))
    })
    const {title, msg} = matchedData<{ title: string; msg: string }>(req)
    const user = req.session.login
    if (user){
      try {
        const post = await prisma.$transaction(async (transaction) => {
          const topic = await transaction.topic.create({
            data: {
              title,
              author: {
                connect: { id: user.id },
              },
            },
          })

          return transaction.post.create({
            data: {
              topic: {
                connect: { id: topic.id },
              },
              contributor: {
                connect: { id: user.id },
              },
              message: msg,
            },
            select: {
              id: true,
              topicId: true,
              contributorId: true,
              message: true,
            },
          })
        })

        return res.status(201).json({success: true, post})
      } catch (error) {
        console.error(error)
        return res.status(500).json({
          success: false,
          msg: 'トピックの作成に失敗しました。',
        })
      }
    }
})

router.get('/:topicId',async (req,res,next)=>{
  try {
    const topic = await prisma.topic.findMany({
      where: { id: req.params.topicId,deletedAt:null },
      select: {
        id: true,
        title: true,
        posts: {
          orderBy: { createdAt: 'desc'},
          select: {
            id: true,
            message: true,
            createdAt: true,
            contributor: {
              select: {id: true,name: true},
            }
          }
        }
      }
    })

    if (!topic) {
      return res.status(404).json({success: false,msg:"トピックが見つかりません"})
    }
    return res.status(200).json({success: true, topic})
  }catch(error){
    console.error(error)
    return res.status(500).json({success: false,msg:"投稿一覧を取得できませんでした"})
  }
})

router.post('/:topicId/post',
  body('message').trim().notEmpty().isLength({max:512}),
  async (req,res,next)=> {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.status(400).json({errors: errors.array()})
    }
    const user = req.session.login
    if (!user) {
      return res.status(400).json({succes: false, msg: "ログインしてください"})
    }
    const {message} = matchedData<{ message: string }>(req)
    const {topicId} = req.params?.topicId
    if(!topicId){
      return res.status(400).json({succes: false,msg: "topicIdを指定してください"})
    }

    try {
      const topic = await prisma.topic.findFirst({
        where: { id: topicId, deletedAt: null },
        select: { id: true },
      })
      if (!topic) {
        return res.status(404).json({ success: false, msg: 'Topicが見つかりません。' })
      }

      const post = await prisma.post.create({
        data: {
          message,
          topic: { connect: { id: topic.id } },
          contributor: { connect: { id: user.id } },
        },
        select: { id: true, topicId: true, message: true, createdAt: true },
      })

      return res.status(201).json({ success: true, post })
    } catch (error) {
      console.error(error)
      return res.status(500).json({ success: false, msg: '投稿できませんでした。' })
    }
  },
)

// PATCH /topic/:topicId — Topicのタイトル変更（作成者のみ）
router.patch(
  '/:topicId',
  body('title').trim().notEmpty().isLength({ max: 256 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() })
    }

    const user = req.session.login
    if (!user) {
      return res.status(401).json({ success: false, msg: 'ログインしてください。' })
    }
    const { title } = matchedData<{ title: string }>(req)
    const {topicId} = req.params?.topicId
    if(!topicId){
      return res.status(400).json({succes: false,msg: "topicIdを指定してください"})
    }

    try {
      const topic = await prisma.topic.findFirst({
        where: { id: topicId, deletedAt: null },
        select: { id: true, authorId: true },
      })
      if (!topic) {
        return res.status(404).json({ success: false, msg: 'Topicが見つかりません。' })
      }
      if (topic.authorId !== user.id) {
        return res.status(403).json({ success: false, msg: '作成者のみ変更できます。' })
      }

      const result = await prisma.topic.updateMany({
        where: { id: topic.id, authorId: user.id, deletedAt: null },
        data: { title },
      })
      if (result.count === 0) {
        return res.status(404).json({ success: false, msg: 'Topicが見つかりません。' })
      }

      return res.json({ success: true, topic: { id: topic.id, title } })
    } catch (error) {
      console.error(error)
      return res.status(500).json({ success: false, msg: 'タイトルを変更できませんでした。' })
    }
  },
)

// DELETE /topic/:topicId — Topicの削除（作成者のみ）
router.delete('/:topicId', async (req, res) => {
  const user = req.session.login
  if (!user) {
    return res.status(401).json({ success: false, msg: 'ログインしてください。' })
  }

  try {
    const topic = await prisma.topic.findFirst({
      where: { id: req.params.topicId, deletedAt: null },
      select: { id: true, authorId: true },
    })
    if (!topic) {
      return res.status(404).json({ success: false, msg: 'Topicが見つかりません。' })
    }
    if (topic.authorId !== user.id) {
      return res.status(403).json({ success: false, msg: '作成者のみ削除できます。' })
    }

    const result = await prisma.topic.updateMany({
      where: { id: topic.id, authorId: user.id, deletedAt: null },
      data: { deletedAt: new Date() },
    })
    if (result.count === 0) {
      return res.status(404).json({ success: false, msg: 'Topicが見つかりません。' })
    }

    return res.json({ success: true, topicId: topic.id })
  } catch (error) {
    console.error(error)
    return res.status(500).json({ success: false, msg: 'Topicを削除できませんでした。' })
  }
})

export default router