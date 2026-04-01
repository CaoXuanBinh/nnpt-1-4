var express = require("express");
var router = express.Router();

let messageModel = require("../schemas/messages");
let userModel = require("../schemas/users");
let { CheckLogin } = require("../utils/authHandler");

// All message endpoints require login
router.use(CheckLogin);

// 1) GET /api/v1/messages/:userId
//    lấy toàn bộ message giữa user hiện tại và userId
router.get("/:userId", async function (req, res, next) {
  try {
    let currentUserId = req.user._id;
    let targetUserId = req.params.userId;

    if (!targetUserId) {
      return res.status(400).send({ message: "userId is required" });
    }

    let messages = await messageModel
      .find({
        isDeleted: false,
        $or: [
          { from: currentUserId, to: targetUserId },
          { from: targetUserId, to: currentUserId },
        ],
      })
      .sort({ createdAt: 1 });

    res.send(messages);
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
});

// 2) POST /api/v1/messages/:userId
//    gửi message đến userId
router.post("/:userId", async function (req, res, next) {
  try {
    let currentUserId = req.user._id;
    let targetUserId = req.params.userId;
    let payload = req.body;

    if (!targetUserId) {
      return res.status(400).send({ message: "to userId is required" });
    }

    let targetUser = await userModel.findOne({ _id: targetUserId, isDeleted: false });
    if (!targetUser) {
      return res.status(404).send({ message: "target user not found" });
    }

    if (!payload || !payload.messageContent) {
      return res.status(400).send({ message: "messageContent is required" });
    }

    let type = payload.messageContent.type;
    let text = payload.messageContent.text;

    if (!type || !text) {
      return res
        .status(400)
        .send({ message: "messageContent.type and messageContent.text are required" });
    }

    if (!["file", "text"].includes(type)) {
      return res.status(400).send({ message: "messageContent.type must be 'file' or 'text'" });
    }

    let newMessage = await messageModel.create({
      from: currentUserId,
      to: targetUserId,
      messageContent: {
        type: type,
        text: text,
      },
    });

    res.status(201).send(newMessage);
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
});

// 3) GET /api/v1/messages
//    lấy message mới nhất của mỗi user mà current user chat với họ
router.get("/", async function (req, res, next) {
  try {
    let currentUserId = req.user._id;

    let lastMessages = await messageModel.aggregate([
      {
        $match: {
          isDeleted: false,
          $or: [{ from: currentUserId }, { to: currentUserId }],
        },
      },
      {
        $addFields: {
          partner: {
            $cond: [{ $eq: ["$from", currentUserId] }, "$to", "$from"],
          },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$partner",
          lastMessage: { $first: "$$ROOT" },
        },
      },
      { $match: { lastMessage: { $ne: null } } },
      { $replaceRoot: { newRoot: "$lastMessage" } },
    ]);

    res.send(lastMessages);
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
});

module.exports = router;
