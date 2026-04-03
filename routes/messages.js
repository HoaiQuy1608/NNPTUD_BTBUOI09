var express = require("express");
var router = express.Router();
let path = require("path");
let multer = require("multer");
let messageModel = require("../schemas/message");
let { checkLogin } = require("../utils/authHandler");

let storageSetting = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },
    filename: function (req, file, cb) {
        let ext = path.extname(file.originalname);
        let name = Date.now() + "-" + Math.round(Math.random() * 2000000000) + ext;
        cb(null, name);
    }
});

let uploadAnyFile = multer({
    storage: storageSetting,
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

router.use(checkLogin);

router.get("/:userID", async function (req, res, next) {
    try {
        let currentUserId = req.user._id;
        let otherUserId = req.params.userID;

        let messages = await messageModel
            .find({
                $or: [
                    { from: currentUserId, to: otherUserId },
                    { from: otherUserId, to: currentUserId }
                ]
            })
            .sort({ createdAt: 1 });

        res.send(messages);
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

router.post("/:userID", uploadAnyFile.single("file"), async function (req, res, next) {
    try {
        let currentUserId = req.user._id;
        let otherUserId = req.params.userID;

        let messageContent;
        if (req.file) {
            messageContent = {
                type: "file",
                text: req.file.path
            };
        } else {
            if (!req.body.text) {
                return res.status(400).send({ message: "text khong duoc de trong" });
            }
            messageContent = {
                type: "text",
                text: req.body.text
            };
        }

        let newMessage = new messageModel({
            from: currentUserId,
            to: otherUserId,
            messageContent: messageContent
        });

        await newMessage.save();
        res.send(newMessage);
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

router.get("/", async function (req, res, next) {
    try {
        let currentUserId = req.user._id;

        let latestMessages = await messageModel.aggregate([
            {
                $match: {
                    $or: [
                        { from: currentUserId },
                        { to: currentUserId }
                    ]
                }
            },
            {
                $addFields: {
                    otherUser: {
                        $cond: [
                            { $eq: ["$from", currentUserId] },
                            "$to",
                            "$from"
                        ]
                    }
                }
            },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: "$otherUser",
                    message: { $first: "$$ROOT" }
                }
            },
            {
                $replaceRoot: {
                    newRoot: "$message"
                }
            },
            { $sort: { createdAt: -1 } }
        ]);

        res.send(latestMessages);
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

module.exports = router;