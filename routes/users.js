var express = require("express");
var router = express.Router();
let exceljs = require('exceljs')
let path = require('path')
let { uploadExcel } = require('../utils/uploadHandler')
let roleModel = require('../schemas/roles')
let mailHandler = require('../utils/mailHandler')

let { validatedResult, CreateAnUserValidator, ModifyAnUserValidator } = require('../utils/validator')
let userModel = require("../schemas/users");
let userController = require('../controllers/users')
let { CheckLogin, CheckRole } = require('../utils/authHandler')

function genRandomPassword(length = 16) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

router.get("/", CheckLogin,CheckRole("ADMIN", "USER"), async function (req, res, next) {
    let users = await userModel
      .find({ isDeleted: false })
    res.send(users);
  });

router.get("/:id", async function (req, res, next) {
  try {
    let result = await userModel
      .find({ _id: req.params.id, isDeleted: false })
    if (result.length > 0) {
      res.send(result);
    }
    else {
      res.status(404).send({ message: "id not found" });
    }
  } catch (error) {
    res.status(404).send({ message: "id not found" });
  }
});

router.post("/import-xlsx", uploadExcel.single('file'), async function (req, res, next) {
  if (!req.file) {
    return res.status(400).send({ message: "Vui lòng upload file XLSX" });
  }

  const workbook = new exceljs.Workbook();
  const pathFile = path.join(__dirname, '../uploads', req.file.filename);
  await workbook.xlsx.readFile(pathFile);
  const worksheet = workbook.worksheets[0];

  const roleUser = await roleModel.findOne({ name: 'user', isDeleted: false });
  if (!roleUser) {
    return res.status(400).send({ message: "Role 'user' chưa tồn tại. Vui lòng tạo role trước." });
  }

  const imported = [];
  const errors = [];
  let mailSentForFirstCreatedUser = false;

  for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex++) {
    const row = worksheet.getRow(rowIndex);
    const username = String(row.getCell(1).value || '').trim();
    let rawEmail = row.getCell(2).value;

    if (rawEmail && typeof rawEmail === 'object') {
      // exceljs formula cell can be {formula, result}; hyperlink cell can be {text, hyperlink}; rich text may be {richText}
      rawEmail = rawEmail.result || rawEmail.text || (rawEmail.richText && rawEmail.richText.map(t => t.text).join('')) || rawEmail.hyperlink || '';
    }

    const email = String(rawEmail || '').trim().toLowerCase();

    if (!username || !email) {
      errors.push({ row: rowIndex, message: 'Thiếu username hoặc email' });
      continue;
    }

    const existUsername = await userModel.findOne({ username: username, isDeleted: false });
    if (existUsername) {
      errors.push({ row: rowIndex, message: 'Username đã tồn tại: ' + username });
      continue;
    }
    const existEmail = await userModel.findOne({ email: email, isDeleted: false });
    if (existEmail) {
      errors.push({ row: rowIndex, message: `Email đã tồn tại: ${email}` });
      continue;
    }

    const passwordPlain = genRandomPassword(16);
    try {
      const newUser = await userController.CreateAnUser(
        username,
        passwordPlain,
        email,
        roleUser._id,
        null,
        null,
        false,
        0
      );

      // Gửi mail cho user đầu tiên được tạo thành công (không phải row đầu tiên lúc có lỗi/trùng)
      if (!mailSentForFirstCreatedUser) {
        try {
          await mailHandler.sendNewUserPassword(email, passwordPlain);
          mailSentForFirstCreatedUser = true;
        } catch (e) {
          // không dừng progress nếu gửi mail lỗi, log để debug
          console.error('sendNewUserPassword failed for', email, e.message);
        }
      }

      imported.push({ row: rowIndex, userId: newUser._id, email });
    } catch (error) {
      errors.push({ row: rowIndex, message: error.message });
    }
  }

  return res.send({ importedCount: imported.length, imported, errors });
});

router.post("/", CreateAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let newItem = await userController.CreateAnUser(
      req.body.username, req.body.password, req.body.email, req.body.role,
      req.body.fullName, req.body.avatarUrl, req.body.status, req.body.loginCount)
    res.send(newItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.put("/:id", ModifyAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });

    if (!updatedItem) return res.status(404).send({ message: "id not found" });

    let populated = await userModel
      .findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(404).send({ message: "id not found" });
    }
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

module.exports = router;