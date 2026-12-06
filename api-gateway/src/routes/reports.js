
const express = require('express');
const router = express.Router();
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const authMiddleware = require('../middleware/auth.middleware');
const { pool } = require('../db/database');
const { writeAuditLog } = require('../utils/audit');

router.use(authMiddleware);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FONT_PATH = path.join(
  __dirname,
  '../../fonts/DejaVuSans.ttf'
);

const OUTPUT_DIR = path.join(
  __dirname,
  '../../reports/generated'
);

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function formatDate(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).slice(0, 10);
}

async function getReportData(userId, startDate, endDate) {
  const mealsResult = await pool.query(
    `SELECT
      COUNT(*) AS total_meals,
      COALESCE(SUM(total_calories), 0) AS total_calories,
      COALESCE(SUM(total_carbs), 0) AS total_carbs,
      COALESCE(SUM(total_protein), 0) AS total_protein,
      COALESCE(SUM(total_fat), 0) AS total_fat
    FROM meals
    WHERE user_id = $1
      AND date BETWEEN $2 AND $3`,
    [userId, startDate, endDate]
  );

  const goalsResult = await pool.query(
    `SELECT
      target_calories,
      target_carbs,
      target_protein,
      target_fat
    FROM goals
    WHERE user_id = $1`,
    [userId]
  );

  const row = mealsResult.rows[0];
  const goal = goalsResult.rows[0];

  return {
    totalMeals: Number(row.total_meals),
    nutrition: {
      calories: Number(row.total_calories),
      carbs: Number(row.total_carbs),
      protein: Number(row.total_protein),
      fat: Number(row.total_fat)
    },
    goals: goal ? {
      calories: Number(goal.target_calories),
      carbs: Number(goal.target_carbs),
      protein: Number(goal.target_protein),
      fat: Number(goal.target_fat)
    } : null
  };
}

// Tạo file PDF có hỗ trợ tiếng Việt
function createPdfFile(filePath, startDate, endDate, data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50
    });

    const output = fs.createWriteStream(filePath);

    output.on('finish', resolve);
    output.on('error', reject);
    doc.on('error', reject);

    doc.pipe(output);

    try {
      doc.font(FONT_PATH);

      doc
        .fontSize(20)
        .text('BÁO CÁO DINH DƯỠNG', {
          align: 'center'
        });

      doc.moveDown();

      doc
        .fontSize(12)
        .text(`Thời gian: ${startDate} đến ${endDate}`);

      doc.text(
        `Ngày tạo: ${new Date().toLocaleString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh'
        })}`
      );

      doc.moveDown();

      doc.fontSize(15).text('1. TỔNG QUAN');

      doc.moveDown(0.5);

      doc.fontSize(12);
      doc.text(`Tổng số bữa ăn: ${data.totalMeals}`);

      doc.moveDown();

      doc.fontSize(15).text('2. THỐNG KÊ DINH DƯỠNG');

      doc.moveDown(0.5);

      doc.fontSize(12);
      doc.text(`Calories: ${data.nutrition.calories} kcal`);
      doc.text(`Carbs: ${data.nutrition.carbs} g`);
      doc.text(`Protein: ${data.nutrition.protein} g`);
      doc.text(`Fat: ${data.nutrition.fat} g`);

      doc.moveDown();

      doc.fontSize(15).text('3. MỤC TIÊU DINH DƯỠNG');

      doc.moveDown(0.5);

      doc.fontSize(12);

      if (data.goals) {
        doc.text(`Calories: ${data.goals.calories} kcal`);
        doc.text(`Carbs: ${data.goals.carbs} g`);
        doc.text(`Protein: ${data.goals.protein} g`);
        doc.text(`Fat: ${data.goals.fat} g`);
      } else {
        doc.text('Chưa thiết lập mục tiêu dinh dưỡng.');
      }

      doc.moveDown(2);

      doc
        .fontSize(10)
        .text('Báo cáo được tạo tự động từ hệ thống kiểm soát chế độ ăn.', {
          align: 'center'
        });

      doc.end();
    } catch (error) {
      doc.destroy();
      reject(error);
    }
  });
}

// POST /api/reports/generate
// Tạo báo cáo PDF
router.post('/generate', async (req, res) => {
  let generatedPdfPath;

  try {
    const userId = req.user.userId;
    const { startDate, endDate } = req.body;

    if (!startDate || !endDate) {
      return res.status(400).json({
        error: {
          message: 'startDate và endDate là bắt buộc',
          code: 'MISSING_FIELDS'
        }
      });
    }

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
      return res.status(400).json({
        error: {
          message: 'Ngày phải có định dạng YYYY-MM-DD hợp lệ',
          code: 'INVALID_DATE'
        }
      });
    }

    if (startDate > endDate) {
      return res.status(400).json({
        error: {
          message: 'startDate phải nhỏ hơn hoặc bằng endDate',
          code: 'INVALID_DATE_RANGE'
        }
      });
    }

    const reportData = await getReportData(
      userId,
      startDate,
      endDate
    );

    const reportId = randomUUID();

    await fs.promises.mkdir(OUTPUT_DIR, {
      recursive: true
    });

    if (!fs.existsSync(FONT_PATH)) {
      throw new Error('Không tìm thấy font DejaVuSans.ttf');
    }

    generatedPdfPath = path.join(
      OUTPUT_DIR,
      `${reportId}.pdf`
    );

    await createPdfFile(
      generatedPdfPath,
      startDate,
      endDate,
      reportData
    );

    const reportUrl = `/api/reports/${reportId}/pdf`;

    await pool.query(
      `INSERT INTO reports (
        report_id,
        user_id,
        start_date,
        end_date,
        file_url
      )
      VALUES ($1, $2, $3, $4, $5)`,
      [
        reportId,
        userId,
        startDate,
        endDate,
        reportUrl
      ]
    );

 // Ghi nhật ký tạo báo cáo PDF
    await writeAuditLog({
      userId,
      actionType: 'GENERATE_REPORT',
      entityType: 'report',
      entityId: reportId,
      status: 'success'
    });

    return res.status(201).json({
      message: 'Tạo báo cáo PDF thành công',
      reportId,
      reportUrl,
      dataUrl: `/api/reports/${reportId}`,
      startDate,
      endDate,
      data: reportData
    });

  } catch (error) {
    if (generatedPdfPath && fs.existsSync(generatedPdfPath)) {
      await fs.promises.unlink(generatedPdfPath).catch(() => {});
    }

    console.error('Generate report error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể tạo báo cáo PDF',
        code: 'GENERATE_REPORT_ERROR'
      }
    });
  }
});

// GET /api/reports/:reportId/pdf
// Tải file PDF, chỉ chủ sở hữu báo cáo được tải
router.get('/:reportId/pdf', async (req, res) => {
  try {
    const { reportId } = req.params;
    const userId = req.user.userId;

    if (!UUID_REGEX.test(reportId)) {
      return res.status(400).json({
        error: {
          message: 'reportId không hợp lệ',
          code: 'INVALID_REPORT_ID'
        }
      });
    }

    const result = await pool.query(
      `SELECT report_id
       FROM reports
       WHERE report_id = $1 AND user_id = $2`,
      [reportId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy báo cáo',
          code: 'REPORT_NOT_FOUND'
        }
      });
    }

    const filePath = path.join(
      OUTPUT_DIR,
      `${reportId}.pdf`
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({
        error: {
          message: 'File PDF không tồn tại',
          code: 'PDF_NOT_FOUND'
        }
      });
    }

    return res.download(
      filePath,
      `bao-cao-dinh-duong-${reportId}.pdf`
    );

  } catch (error) {
    console.error('Download report error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể tải báo cáo PDF',
        code: 'DOWNLOAD_REPORT_ERROR'
      }
    });
  }
});

// GET /api/reports/:reportId
// Xem nội dung báo cáo JSON
router.get('/:reportId', async (req, res) => {
  try {
    const userId = req.user.userId;
    const { reportId } = req.params;

    if (!UUID_REGEX.test(reportId)) {
      return res.status(400).json({
        error: {
          message: 'reportId không hợp lệ',
          code: 'INVALID_REPORT_ID'
        }
      });
    }

    const result = await pool.query(
      `SELECT
        report_id,
        start_date,
        end_date,
        file_url,
        created_at
      FROM reports
      WHERE report_id = $1 AND user_id = $2`,
      [reportId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: {
          message: 'Không tìm thấy báo cáo',
          code: 'REPORT_NOT_FOUND'
        }
      });
    }

    const report = result.rows[0];

    const reportData = await getReportData(
      userId,
      formatDate(report.start_date),
      formatDate(report.end_date)
    );

    return res.status(200).json({
      reportId: report.report_id,
      startDate: formatDate(report.start_date),
      endDate: formatDate(report.end_date),
      reportUrl: report.file_url,
      createdAt: report.created_at,
      data: reportData
    });

  } catch (error) {
    console.error('Get report error:', error);

    return res.status(500).json({
      error: {
        message: 'Không thể lấy báo cáo',
        code: 'GET_REPORT_ERROR'
      }
    });
  }
});

module.exports = router;
