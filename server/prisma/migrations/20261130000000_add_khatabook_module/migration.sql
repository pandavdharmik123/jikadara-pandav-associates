-- CreateEnum
CREATE TYPE "KhatabookUserStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "KhatabookUser" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobileNumber" TEXT,
    "address" TEXT,
    "description" TEXT,
    "status" "KhatabookUserStatus" NOT NULL DEFAULT 'ACTIVE',
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KhatabookUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KhatabookEntry" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "khatabookUserId" TEXT NOT NULL,
    "sourceExpenseId" TEXT NOT NULL,
    "sourceExpenseType" TEXT NOT NULL DEFAULT 'OFFICE_LEDGER',
    "description" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "expenseDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "reassignedFromUserId" TEXT,
    "reassignedAt" TIMESTAMP(3),
    "lastEditedAt" TIMESTAMP(3),
    "lastEditedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KhatabookEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KhatabookUser_ownerUserId_isDeleted_status_idx" ON "KhatabookUser"("ownerUserId", "isDeleted", "status");
CREATE INDEX "KhatabookUser_name_idx" ON "KhatabookUser"("name");

-- CreateIndex
CREATE UNIQUE INDEX "KhatabookEntry_sourceExpenseId_key" ON "KhatabookEntry"("sourceExpenseId");
CREATE INDEX "KhatabookEntry_ownerUserId_khatabookUserId_idx" ON "KhatabookEntry"("ownerUserId", "khatabookUserId");
CREATE INDEX "KhatabookEntry_khatabookUserId_expenseDate_idx" ON "KhatabookEntry"("khatabookUserId", "expenseDate");
CREATE INDEX "KhatabookEntry_expenseDate_idx" ON "KhatabookEntry"("expenseDate");

-- AddForeignKey
ALTER TABLE "KhatabookEntry" ADD CONSTRAINT "KhatabookEntry_khatabookUserId_fkey" FOREIGN KEY ("khatabookUserId") REFERENCES "KhatabookUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
