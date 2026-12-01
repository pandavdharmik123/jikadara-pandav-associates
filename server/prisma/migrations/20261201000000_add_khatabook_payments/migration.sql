-- CreateEnum
CREATE TYPE "KhatabookPaymentMode" AS ENUM ('CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER');

-- CreateTable
CREATE TABLE "KhatabookPayment" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "khatabookUserId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "paymentMode" "KhatabookPaymentMode" NOT NULL DEFAULT 'CASH',
    "reference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KhatabookPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KhatabookPayment_ownerUserId_khatabookUserId_idx" ON "KhatabookPayment"("ownerUserId", "khatabookUserId");
CREATE INDEX "KhatabookPayment_khatabookUserId_paymentDate_idx" ON "KhatabookPayment"("khatabookUserId", "paymentDate");
CREATE INDEX "KhatabookPayment_paymentDate_idx" ON "KhatabookPayment"("paymentDate");

-- AddForeignKey
ALTER TABLE "KhatabookPayment" ADD CONSTRAINT "KhatabookPayment_khatabookUserId_fkey" FOREIGN KEY ("khatabookUserId") REFERENCES "KhatabookUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
