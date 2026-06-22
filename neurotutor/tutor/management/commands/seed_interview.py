from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from tutor.models import PlacementCell, Student, CompanyPack, TutorQuestion
from django.utils import timezone
from datetime import date

User = get_user_model()

class Command(BaseCommand):
    help = 'Seeds database with default PlacementCell, Student links, CompanyPacks, and TutorQuestions for voice interviews.'

    def handle(self, *args, **options):
        self.stdout.write("Seeding interview database...")

        # 1. Create or get default PlacementCell (College)
        cell, cell_created = PlacementCell.objects.get_or_create(
            name="NeuroTutor Academy",
            defaults={
                "domain": "neurotutor.ai",
                "is_active": True
            }
        )
        if cell_created:
            self.stdout.write(f"[+] Created default PlacementCell: {cell.name}")
        else:
            self.stdout.write(f"[*] Found existing PlacementCell: {cell.name}")

        # 2. Link all existing Users to Student profile if not already linked
        student_count = 0
        for user in User.objects.all():
            if not Student.objects.filter(user=user).exists():
                Student.objects.create(
                    user=user,
                    college=cell,
                    roll_number=f"NT-{user.id:04d}",
                    cohort_year=2026,
                    branch="CS"
                )
                student_count += 1
        self.stdout.write(f"[+] Created Student profiles for {student_count} existing users.")

        # 3. Create CompanyPacks
        company_data = [
            {"name": "Google", "desc": "Technical engineering and systems interviews at Google scale."},
            {"name": "Microsoft", "desc": "Design, algorithms, and collaborative system design focus."},
            {"name": "Amazon", "desc": "Microservices, scalability, and Leadership Principles focus."},
            {"name": "General", "desc": "Core computer science concepts, object-oriented design, and DSA."},
        ]

        packs = {}
        for c in company_data:
            pack, created = CompanyPack.objects.get_or_create(
                college=cell,
                company_name=c["name"],
                defaults={
                    "description": c["desc"],
                    "refresh_date": date.today()
                }
            )
            packs[c["name"]] = pack
            if created:
                self.stdout.write(f"[+] Created CompanyPack: {c['name']}")

        # 4. Create TutorQuestions for each pack
        questions_by_pack = {
            "Google": [
                "Explain how you would design a rate limiter for a high-traffic API that handles billions of requests daily.",
                "What is the difference between a process and a thread, and how does the operating system handle context switching?",
                "How does Google Search handle spelling corrections efficiently using trie data structures or edit distance?",
                "Describe a situation where you had to debug a memory leak in a large distributed application.",
                "How would you design a highly available distributed key-value store like Google's Bigtable?",
            ],
            "Microsoft": [
                "Walk me through how React's reconciliation algorithm works under the hood.",
                "Explain the difference between REST and GraphQL APIs, and when you would choose one over the other.",
                "How would you optimize a database query that is performing slowly due to missing indexes?",
                "What is the difference between synchronous and asynchronous programming, and how do event loops manage tasks?",
                "Describe how you would design a collaborative real-time document editor like Microsoft Word Online.",
            ],
            "Amazon": [
                "Tell me about a time you had to make a quick decision without all the data. What was the impact?",
                "How would you design a URL shortener system like bit.ly that handles millions of requests per day?",
                "Describe a challenging technical problem you solved and the exact architectural tradeoffs you made.",
                "What are the trade-offs between SQL and NoSQL databases, and how do you decide which one to use?",
                "How do microservices communicate reliably in a distributed e-commerce system during peak traffic?",
            ],
            "General": [
                "Explain the concept of inheritance and polymorphism in Object-Oriented Programming with a clear example.",
                "What is the time complexity of searching, inserting, and deleting in a balanced Binary Search Tree?",
                "How does HTTP/2 improve performance compared to HTTP/1.1, and what are its key features?",
                "What is a dead lock in operating systems, and how can it be detected and prevented?",
                "Explain the difference between TCP and UDP protocols, and name two real-world use cases for each.",
            ]
        }

        q_count = 0
        for pack_name, questions in questions_by_pack.items():
            pack = packs[pack_name]
            for idx, q_text in enumerate(questions):
                q, created = TutorQuestion.objects.get_or_create(
                    company_pack=pack,
                    question_text=q_text,
                    defaults={
                        "expected_keywords": ["system", "design", "scalable", "architecture"],
                        "rubric_guidelines": "Look for clarity, structured STAR method approach, and proper trade-off analysis.",
                        "difficulty": "medium",
                        "bloom_level": "understand"
                    }
                )
                if created:
                    q_count += 1

        self.stdout.write(self.style.SUCCESS(f"[+] Seeded {q_count} questions across packs successfully."))
